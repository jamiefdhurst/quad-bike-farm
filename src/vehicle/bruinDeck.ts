import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Vec3 } from './detail/moulded.ts';
import { behindEdge, bothSides, fairLine, fairNet, netNormals, netSkin, otherSide, turnedEdge, type Net, type SkinOpts } from './detail/plastics.ts';

// The Bruin's plastics, tank cover and seat, measured off photos of several real ones of 2002 to 2006 (#2332; the issue has the links). Where each
// camera stood was worked out from 26 points marked in two or more of seven photos, the published wheelbase (1.275 m) as the rule and the two
// sides mirror images; each line was then marked in up to three photos, met in space and averaged. Metres, x out from the middle (the left side; the
// right is its mirror image), y up from the ground, z forward. Pure geometry, no materials, so it can be tested in node.
//
// Each moulding is a net (detail/plastics.ts): rows from one end of it to the other, and in each row the same columns from the middle outwards.

/** How thick the plastic is: what shows at its turned-under edges. */
const THICK = 0.004;

/**
 * The front moulding: from the bolt behind the wheel up the back of the arch, over the top and down to the nose. The fifth column is the ridge that runs
 * along the mudguard into the lamp's outer corner; the last is the arch's lip.
 */
export const FRONT: Net = [
  [[0.270, 0.605, 0.275], [0.320, 0.602, 0.270], [0.370, 0.600, 0.267], [0.410, 0.600, 0.265], [0.445, 0.600, 0.265], [0.475, 0.600, 0.270], [0.495, 0.600, 0.288], [0.500, 0.600, 0.310]],
  [[0.255, 0.690, 0.270], [0.310, 0.685, 0.262], [0.365, 0.682, 0.257], [0.410, 0.680, 0.254], [0.447, 0.680, 0.254], [0.478, 0.679, 0.262], [0.498, 0.676, 0.292], [0.503, 0.670, 0.334]],
  [[0.245, 0.765, 0.290], [0.305, 0.760, 0.280], [0.365, 0.756, 0.272], [0.410, 0.753, 0.267], [0.447, 0.752, 0.267], [0.479, 0.750, 0.278], [0.499, 0.745, 0.315], [0.503, 0.736, 0.367]],
  [[0.235, 0.830, 0.325], [0.300, 0.825, 0.312], [0.365, 0.820, 0.302], [0.410, 0.817, 0.296], [0.446, 0.815, 0.296], [0.479, 0.811, 0.310], [0.499, 0.802, 0.352], [0.503, 0.790, 0.405]],
  [[0.215, 0.868, 0.370], [0.290, 0.865, 0.360], [0.360, 0.862, 0.350], [0.405, 0.860, 0.345], [0.442, 0.858, 0.345], [0.477, 0.851, 0.362], [0.498, 0.838, 0.402], [0.503, 0.820, 0.452]],
  [[0.190, 0.885, 0.430], [0.280, 0.885, 0.420], [0.355, 0.888, 0.412], [0.400, 0.891, 0.407], [0.438, 0.892, 0.407], [0.474, 0.881, 0.422], [0.497, 0.862, 0.455], [0.502, 0.832, 0.500]],
  [[0.158, 0.888, 0.500], [0.262, 0.888, 0.490], [0.345, 0.893, 0.485], [0.395, 0.904, 0.480], [0.435, 0.911, 0.480], [0.472, 0.898, 0.487], [0.496, 0.872, 0.510], [0.501, 0.837, 0.545]],
  // Under the cowl and across the bonnet, its middle standing a crease above the rest.
  [[0, 0.884, 0.572], [0.178, 0.886, 0.568], [0.310, 0.888, 0.572], [0.385, 0.905, 0.575], [0.430, 0.916, 0.575], [0.469, 0.902, 0.578], [0.494, 0.875, 0.585], [0.499, 0.838, 0.595]],
  [[0, 0.878, 0.640], [0.155, 0.876, 0.645], [0.280, 0.868, 0.650], [0.372, 0.892, 0.653], [0.425, 0.908, 0.655], [0.464, 0.894, 0.660], [0.490, 0.868, 0.665], [0.495, 0.834, 0.670]],
  [[0, 0.856, 0.730], [0.150, 0.854, 0.735], [0.268, 0.847, 0.740], [0.360, 0.872, 0.745], [0.412, 0.887, 0.748], [0.452, 0.873, 0.752], [0.480, 0.850, 0.755], [0.486, 0.819, 0.755]],
  [[0, 0.838, 0.805], [0.148, 0.837, 0.808], [0.260, 0.838, 0.812], [0.340, 0.857, 0.814], [0.394, 0.864, 0.812], [0.432, 0.848, 0.812], [0.464, 0.828, 0.810], [0.472, 0.802, 0.807]],
  // The front edge: the bonnet's lip over the grille, then over the lamp to its outer corner and the arch's lip.
  [[0, 0.814, 0.925], [0.147, 0.815, 0.905], [0.250, 0.842, 0.893], [0.320, 0.852, 0.878], [0.385, 0.842, 0.858], [0.432, 0.812, 0.848], [0.452, 0.792, 0.845], [0.460, 0.778, 0.840]],
];
const FRONT_FINE = { along: 2, across: 2, sharpCols: [1, 6] } satisfies SkinOpts;
/** The columns of the measured net the bonnet stops and the mudguard starts at, along the valley between the two. */
const FRONT_SPLIT = 3;

/** The lamp's opening in the nose, from its outer corner in along the top, round the inner end and back along the bottom. */
export const RIM: readonly Vec3[] = [
  [0.373, 0.834, 0.861], [0.335, 0.842, 0.874], [0.290, 0.840, 0.886], [0.250, 0.828, 0.898], [0.215, 0.803, 0.912], [0.195, 0.770, 0.930],
  [0.190, 0.735, 0.950], [0.205, 0.718, 0.948], [0.245, 0.722, 0.930], [0.290, 0.741, 0.908], [0.330, 0.770, 0.888], [0.358, 0.803, 0.872],
];
/** The border of the painted bezel round it: against the front moulding's edge along the top, the grille at the inner end, and free below. */
export const BEZEL: readonly Vec3[] = [
  [0.432, 0.812, 0.848], [0.385, 0.842, 0.858], [0.320, 0.852, 0.878], [0.250, 0.842, 0.893], [0.199, 0.829, 0.899], [0.160, 0.792, 0.920],
  [0.160, 0.742, 0.951], [0.180, 0.700, 0.962], [0.240, 0.700, 0.938], [0.310, 0.708, 0.905], [0.385, 0.732, 0.876], [0.458, 0.776, 0.841],
];
/** The lamp set deep behind it: a round lens with nothing round it, its middle and radius. */
export const LAMP = { x: 0.290, y: 0.789, z: 0.864, r: 0.046 };

/** The front cowl ahead of the bars: from its top edge down its flat sloping face, set back a step below the badge, to the bonnet. The fourth and later columns are its sides, which run back to the tank. */
export const COWL: Net = [
  [[0, 0.996, 0.536], [0.045, 0.994, 0.536], [0.080, 0.981, 0.531], [0.093, 0.965, 0.512], [0.106, 0.945, 0.488], [0.119, 0.928, 0.470]],
  [[0, 0.961, 0.564], [0.049, 0.960, 0.564], [0.087, 0.951, 0.557], [0.100, 0.939, 0.537], [0.112, 0.925, 0.510], [0.123, 0.914, 0.488]],
  [[0, 0.953, 0.562], [0.050, 0.952, 0.562], [0.088, 0.944, 0.558], [0.101, 0.934, 0.539], [0.113, 0.921, 0.512], [0.124, 0.911, 0.492]],
  [[0, 0.915, 0.578], [0.056, 0.914, 0.578], [0.101, 0.907, 0.570], [0.112, 0.901, 0.553], [0.122, 0.895, 0.532], [0.130, 0.890, 0.512]],
  [[0, 0.868, 0.594], [0.060, 0.868, 0.594], [0.114, 0.864, 0.578], [0.123, 0.862, 0.566], [0.131, 0.860, 0.550], [0.138, 0.856, 0.532]],
];

const FOOT_ROWS = 7;
/** The rear moulding, from its bolt ahead of the wheel up beside the seat and back to the tail's lower edge. */
const REAR_FROM_FOOT: Net = [
  [[0.300, 0.600, -0.215], [0.350, 0.602, -0.225], [0.400, 0.603, -0.228], [0.450, 0.604, -0.228], [0.490, 0.604, -0.229], [0.525, 0.604, -0.238], [0.548, 0.604, -0.262], [0.555, 0.602, -0.298]],
  [[0.254, 0.680, -0.160], [0.300, 0.680, -0.185], [0.360, 0.680, -0.215], [0.430, 0.680, -0.232], [0.485, 0.680, -0.238], [0.525, 0.678, -0.250], [0.550, 0.672, -0.285], [0.557, 0.665, -0.320]],
  [[0.224, 0.752, -0.205], [0.270, 0.748, -0.212], [0.345, 0.742, -0.235], [0.425, 0.740, -0.250], [0.483, 0.738, -0.255], [0.525, 0.735, -0.268], [0.551, 0.726, -0.310], [0.558, 0.715, -0.352]],
  [[0.218, 0.774, -0.300], [0.265, 0.785, -0.295], [0.345, 0.792, -0.300], [0.425, 0.795, -0.303], [0.483, 0.795, -0.305], [0.526, 0.790, -0.320], [0.553, 0.775, -0.360], [0.560, 0.757, -0.400]],
  [[0.215, 0.789, -0.410], [0.260, 0.803, -0.400], [0.340, 0.825, -0.385], [0.420, 0.842, -0.378], [0.483, 0.845, -0.378], [0.527, 0.838, -0.390], [0.555, 0.812, -0.420], [0.562, 0.778, -0.452]],
  [[0.210, 0.808, -0.500], [0.255, 0.825, -0.490], [0.335, 0.853, -0.475], [0.415, 0.872, -0.465], [0.482, 0.876, -0.465], [0.528, 0.867, -0.470], [0.557, 0.838, -0.490], [0.564, 0.793, -0.525]],
  [[0.200, 0.832, -0.585], [0.250, 0.846, -0.575], [0.330, 0.868, -0.565], [0.410, 0.885, -0.560], [0.480, 0.889, -0.560], [0.528, 0.879, -0.560], [0.558, 0.850, -0.575], [0.565, 0.804, -0.600]],
  // Behind the seat and right across under the rack.
  [[0, 0.850, -0.690], [0.205, 0.853, -0.668], [0.325, 0.870, -0.660], [0.405, 0.886, -0.660], [0.478, 0.890, -0.660], [0.527, 0.881, -0.660], [0.558, 0.853, -0.665], [0.565, 0.814, -0.675]],
  [[0, 0.853, -0.760], [0.205, 0.855, -0.760], [0.315, 0.868, -0.760], [0.400, 0.885, -0.760], [0.474, 0.889, -0.760], [0.524, 0.881, -0.760], [0.556, 0.855, -0.760], [0.564, 0.826, -0.760]],
  [[0, 0.850, -0.840], [0.205, 0.851, -0.840], [0.310, 0.864, -0.840], [0.395, 0.881, -0.840], [0.468, 0.884, -0.840], [0.519, 0.876, -0.838], [0.552, 0.853, -0.835], [0.561, 0.829, -0.832]],
  [[0, 0.845, -0.905], [0.205, 0.846, -0.908], [0.310, 0.850, -0.910], [0.395, 0.862, -0.910], [0.465, 0.864, -0.908], [0.515, 0.855, -0.905], [0.547, 0.835, -0.900], [0.557, 0.812, -0.890]],
  // The tail's face, and its edge, which climbs from beside the lamp to the mudguard's tip.
  [[0, 0.822, -0.934], [0.205, 0.822, -0.938], [0.310, 0.824, -0.944], [0.390, 0.831, -0.948], [0.460, 0.832, -0.948], [0.510, 0.822, -0.944], [0.541, 0.809, -0.938], [0.553, 0.802, -0.925]],
  [[0, 0.772, -0.940], [0.205, 0.770, -0.944], [0.310, 0.775, -0.954], [0.388, 0.782, -0.958], [0.455, 0.792, -0.958], [0.505, 0.798, -0.952], [0.538, 0.800, -0.943], [0.551, 0.800, -0.928]],
  [[0, 0.722, -0.944], [0.205, 0.720, -0.948], [0.310, 0.728, -0.960], [0.385, 0.736, -0.965], [0.450, 0.755, -0.963], [0.500, 0.775, -0.958], [0.535, 0.793, -0.948], [0.550, 0.798, -0.931]],
];
/** Tail first, so that every net here runs forwards and its skin looks out. */
export const REAR: Net = [...REAR_FROM_FOOT].reverse();
const REAR_FINE = { along: 2, across: 2, sharpCols: [6] } satisfies SkinOpts;
const REAR_SPLIT = 2;

/** The tank cover, from under the cowl back to where the seat runs up it: the middle first, its lower edge against the side covers last. */
const TANK_FROM_FRONT: Net = [
  [[0, 0.900, 0.462], [0.060, 0.905, 0.464], [0.100, 0.913, 0.472], [0.1130, 0.9125, 0.4855], [0.1240, 0.8960, 0.5065], [0.1474, 0.8738, 0.5175], [0.167, 0.851, 0.515]], // on under the cowl's sides and the mudguards' edges, which lie over it
  [[0, 0.921, 0.437], [0.064, 0.923, 0.438], [0.113, 0.922, 0.442], [0.142, 0.910, 0.450], [0.161, 0.883, 0.462], [0.174, 0.858, 0.468], [0.182, 0.835, 0.462]], // so that its front corners turn in even steps
  [[0, 0.940, 0.410], [0.068, 0.940, 0.411], [0.120, 0.930, 0.414], [0.160, 0.904, 0.416], [0.190, 0.870, 0.412], [0.208, 0.842, 0.404], [0.219, 0.818, 0.380]],
  [[0, 0.975, 0.340], [0.075, 0.972, 0.340], [0.135, 0.952, 0.338], [0.178, 0.918, 0.330], [0.208, 0.875, 0.318], [0.222, 0.830, 0.305], [0.226, 0.790, 0.290]],
  [[0, 1.003, 0.250], [0.078, 1.000, 0.250], [0.138, 0.982, 0.248], [0.180, 0.945, 0.245], [0.207, 0.895, 0.240], [0.220, 0.840, 0.232], [0.222, 0.786, 0.225]],
  [[0, 1.022, 0.160], [0.075, 1.018, 0.160], [0.132, 1.000, 0.158], [0.172, 0.965, 0.155], [0.195, 0.920, 0.150], [0.206, 0.875, 0.146], [0.210, 0.833, 0.142]],
  [[0, 1.029, 0.085], [0.070, 1.025, 0.084], [0.122, 1.007, 0.080], [0.158, 0.978, 0.075], [0.180, 0.945, 0.070], [0.191, 0.913, 0.066], [0.195, 0.883, 0.062]],
  [[0, 1.005, 0.015], [0.062, 1.002, 0.015], [0.108, 0.988, 0.012], [0.142, 0.968, 0.008], [0.163, 0.948, 0.005], [0.175, 0.930, 0.002], [0.180, 0.914, 0.000]],
  [[0, 0.950, -0.075], [0.058, 0.950, -0.075], [0.100, 0.944, -0.072], [0.130, 0.936, -0.066], [0.150, 0.932, -0.058], [0.160, 0.929, -0.050], [0.165, 0.926, -0.044]],
];
export const TANK: Net = [...TANK_FROM_FRONT].reverse();
/** Its filler cap: on the middle of the crown, ahead of you, laid back with the tank's slope there. */
export const TANK_CAP = { y: 1.022, z: 0.160, lean: 0.15 } as const;

/** The black side cover under the tank and the seat: its top edge along them first, down to the engine; front to back. */
const SIDE_FROM_FRONT: Net = [
  [[0.236, 0.780, 0.250], [0.242, 0.730, 0.250], [0.244, 0.685, 0.250], [0.244, 0.640, 0.250], [0.242, 0.600, 0.248]],
  [[0.219, 0.828, 0.150], [0.231, 0.770, 0.148], [0.239, 0.715, 0.146], [0.242, 0.665, 0.143], [0.241, 0.615, 0.140]],
  [[0.203, 0.880, 0.062], [0.222, 0.812, 0.055], [0.235, 0.745, 0.045], [0.241, 0.690, 0.038], [0.241, 0.637, 0.030]],
  [[0.186, 0.916, -0.004], [0.213, 0.845, -0.035], [0.233, 0.775, -0.050], [0.240, 0.715, -0.060], [0.241, 0.662, -0.070]],
  [[0.179, 0.926, -0.044], [0.200, 0.868, -0.102], [0.217, 0.808, -0.156], [0.228, 0.755, -0.192], [0.242, 0.672, -0.155]],
];
export const SIDE: Net = [...SIDE_FROM_FRONT].reverse();

/** The seat, one long dish: up the back of the tank at the front, lowest under you, thick at the back. The middle first, the lower edge last. */
const SEAT_FROM_FRONT: Net = [
  [[0, 0.950, -0.062], [0.060, 0.950, -0.062], [0.115, 0.942, -0.062], [0.158, 0.917, -0.078], [0.185, 0.864, -0.120], [0.202, 0.805, -0.172], [0.210, 0.757, -0.210]],
  [[0, 0.921, -0.140], [0.070, 0.921, -0.140], [0.125, 0.912, -0.142], [0.168, 0.887, -0.155], [0.194, 0.845, -0.180], [0.209, 0.800, -0.208], [0.215, 0.760, -0.235]],
  [[0, 0.902, -0.220], [0.080, 0.902, -0.220], [0.140, 0.895, -0.222], [0.181, 0.871, -0.230], [0.204, 0.836, -0.245], [0.216, 0.800, -0.260], [0.220, 0.764, -0.275]],
  [[0, 0.898, -0.290], [0.085, 0.899, -0.290], [0.150, 0.893, -0.290], [0.190, 0.870, -0.295], [0.211, 0.837, -0.305], [0.221, 0.805, -0.315], [0.225, 0.772, -0.325]],
  [[0, 0.913, -0.380], [0.090, 0.914, -0.380], [0.157, 0.907, -0.380], [0.197, 0.881, -0.383], [0.217, 0.847, -0.390], [0.225, 0.815, -0.400], [0.228, 0.784, -0.410]],
  [[0, 0.930, -0.430], [0.090, 0.931, -0.430], [0.160, 0.923, -0.430], [0.199, 0.895, -0.432], [0.218, 0.858, -0.438], [0.226, 0.825, -0.446], [0.227, 0.790, -0.454]],
  [[0, 0.946, -0.480], [0.090, 0.947, -0.480], [0.160, 0.939, -0.480], [0.199, 0.910, -0.480], [0.218, 0.872, -0.485], [0.225, 0.836, -0.492], [0.226, 0.799, -0.500]],
  [[0, 0.964, -0.550], [0.090, 0.965, -0.550], [0.158, 0.957, -0.550], [0.197, 0.926, -0.550], [0.214, 0.886, -0.555], [0.221, 0.850, -0.560], [0.221, 0.814, -0.565]],
  [[0, 0.971, -0.630], [0.085, 0.971, -0.630], [0.148, 0.961, -0.630], [0.184, 0.933, -0.630], [0.200, 0.896, -0.630], [0.207, 0.865, -0.630], [0.207, 0.833, -0.630]],
  [[0, 0.958, -0.690], [0.080, 0.957, -0.690], [0.135, 0.947, -0.688], [0.168, 0.922, -0.685], [0.184, 0.892, -0.682], [0.190, 0.868, -0.680], [0.190, 0.845, -0.678]],
  [[0, 0.905, -0.716], [0.074, 0.904, -0.716], [0.124, 0.898, -0.713], [0.150, 0.886, -0.708], [0.163, 0.873, -0.704], [0.169, 0.860, -0.700], [0.170, 0.846, -0.696]],
];
export const SEAT: Net = [...SEAT_FROM_FRONT].reverse();
/** Which of its rows the part that lifts off with the catch ends at, and the part a girl sits on behind you starts: one line sewn across it. */
const SEAT_SPLIT = SEAT.length - 1 - 5;

/** The black shield behind the front wheel, below the paint: the footboard's front wall. Inner edge to outer, from the top down. */
export const SHIELD: Net = [
  [[0.250, 0.622, 0.278], [0.320, 0.620, 0.273], [0.390, 0.618, 0.269], [0.450, 0.617, 0.268], [0.482, 0.616, 0.281], [0.495, 0.613, 0.314]],
  [[0.252, 0.500, 0.250], [0.320, 0.500, 0.248], [0.390, 0.500, 0.246], [0.450, 0.500, 0.246], [0.488, 0.500, 0.255], [0.503, 0.500, 0.290]],
  [[0.255, 0.378, 0.238], [0.320, 0.378, 0.236], [0.390, 0.377, 0.235], [0.450, 0.376, 0.235], [0.488, 0.375, 0.243], [0.504, 0.374, 0.270]],
];
/** And the one ahead of the rear wheel. */
export const REAR_SHIELD: Net = [
  [[0.250, 0.620, -0.218], [0.350, 0.620, -0.232], [0.440, 0.620, -0.236], [0.500, 0.620, -0.241], [0.537, 0.620, -0.262], [0.549, 0.618, -0.300]],
  [[0.250, 0.500, -0.226], [0.350, 0.500, -0.232], [0.440, 0.500, -0.234], [0.500, 0.500, -0.238], [0.541, 0.500, -0.254], [0.555, 0.500, -0.285]],
  [[0.250, 0.366, -0.236], [0.350, 0.366, -0.237], [0.440, 0.364, -0.238], [0.500, 0.362, -0.240], [0.540, 0.359, -0.254], [0.553, 0.358, -0.278]],
];
/** The footboard's height, where a boot stands on its blocks, and where its outer edge runs from and to. */
export const BOARD = { y: 0.388, inner: 0.245, from: [0.504, 0.262], to: [0.553, -0.262], lip: 0.402, low: 0.366 } as const;

// Making them ------------------------------------------------------------------

/** A fine net's skin in two pieces, split down one of its columns, both lit as the one surface they are. */
function splitSkin(net: Net, col: number, opts?: Parameters<typeof netSkin>[1]): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const whole = netSkin(net, opts);
  const m = net[0].length - 1;
  const { position, normal } = whole.attributes;
  const cut = (keep: (j: number) => boolean): THREE.BufferGeometry => {
    const [p, n]: [number[], number[]] = [[], []];
    for (let v = 0; v < position.count; v++) {
      if (!keep(Math.floor(v / 6) % m)) continue; // two triangles to each cell, row by row
      p.push(position.getX(v), position.getY(v), position.getZ(v));
      n.push(normal.getX(v), normal.getY(v), normal.getZ(v));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    return g;
  };
  return [cut((j) => j < col), cut((j) => j >= col)];
}

const part = (net: Net, from: number, to?: number): Net => net.map((row) => row.slice(from, to));
const pick = (g: THREE.BufferGeometry, side: number): THREE.BufferGeometry => (side > 0 ? g : otherSide(g));

const frontNet = () => fairNet(FRONT, FRONT_FINE);
const rearNet = () => fairNet(REAR, REAR_FINE);

/** The bezel round one lamp, a closed ring from the opening out to its border, tucked under the bonnet's edge along the top. */
function bezel(): { ring: Vec3[][]; rim: Vec3[] } {
  const rim = fairLine([...RIM, RIM[0]], 3);
  const out = fairLine([...BEZEL, BEZEL[0]], 3, [4, 7, 11]);
  const mid = rim.map((p, i): Vec3 => [(p[0] + out[i][0]) / 2, (p[1] + out[i][1]) / 2 + 0.001, (p[2] + out[i][2]) / 2 + 0.004]);
  return { ring: [rim, mid, out], rim };
}

/** The bonnet and nose: the middle of the front moulding, both sides, with the lamps' bezels. */
export function frontPanelGeometry(): THREE.BufferGeometry {
  const net = frontNet();
  const [k, foot] = [FRONT_SPLIT * 2, 7 * 2];
  const inner = part(net, 0, k + 1);
  const { ring } = bezel();
  return bothSides(mergeGeometries([
    splitSkin(net, k)[0],
    turnedEdge(inner, 'last', { thick: 0.022, back: 0.012, to: 2 }), // its lip over the grille
    turnedEdge(inner, 'last', { thick: THICK, back: 0.016, from: 2 }),
    turnedEdge(inner, 'start', { thick: THICK, back: 0.006, to: foot }),
    turnedEdge(inner, 'first', { thick: THICK, back: 0.01 }),
    netSkin(ring, { crease: 0.9 }),
    turnedEdge(ring, 'last', { thick: 0.003, back: 0.012 }),
  ]));
}

/** One front mudguard, from the valley beside the bonnet out over its ridge and down to the arch's lip. */
export function frontFenderGeometry(side: number): THREE.BufferGeometry {
  const net = frontNet();
  const outer = part(net, FRONT_SPLIT * 2);
  return pick(mergeGeometries([
    splitSkin(net, FRONT_SPLIT * 2)[1],
    turnedEdge(outer, 'end', { thick: THICK, back: 0.022 }),
    turnedEdge(outer, 'first', { thick: THICK, back: 0.01 }),
    turnedEdge(outer, 'last', { thick: THICK, back: 0.01 }),
  ]), side);
}

/** What you see up inside the arches behind the front wheel and ahead of the back one: the black inner side of each mudguard's foot, 6 mm in from the paint. */
export function archLining(side: number): THREE.BufferGeometry {
  const lining = (net: Net, inFoot: (z: number) => boolean): THREE.BufferGeometry => {
    const outer = part(net, Math.max(0, net[0].findIndex((_, j) => net.some((row) => row[j][0] > 0.25)) - 1)); // from the inner wall out
    const n = netNormals(outer);
    const every = (i: number, last: number) => i % 2 === 0 || i === last;
    const rows = outer.map((row, i) => row.map((p, j): Vec3 => [p[0] - n[i][j][0] * 0.006, p[1] - n[i][j][1] * 0.006, p[2] - n[i][j][2] * 0.006]).filter((_, j) => every(j, row.length - 1)));
    const feet = outer.flatMap((row, i) => (inFoot(row[row.length - 1][2]) ? [i] : []));
    return netSkin(rows.filter((_, i) => feet.includes(i) && every(i - feet[0], feet[feet.length - 1] - feet[0])), { flip: true });
  };
  return pick(mergeGeometries([lining(frontNet(), (z) => z < 0.5), lining(rearNet(), (z) => z > -0.5)]), side);
}

/** The middle of the rear moulding: beside the seat, across under the rack and the tail's face, both sides. */
export function rearPanelGeometry(): THREE.BufferGeometry {
  const net = rearNet();
  const k = REAR_SPLIT * 2;
  const inner = part(net, 0, k + 1);
  const last = net.length - 1;
  return bothSides(mergeGeometries([
    splitSkin(net, k)[0],
    turnedEdge(inner, 'first', { thick: THICK, back: 0.02 }),
    turnedEdge(inner, 'start', { thick: THICK, back: 0.008, from: last - FOOT_ROWS * 2, to: last }),
    turnedEdge(inner, 'last', { thick: THICK }),
  ]));
}

/** One rear mudguard. */
export function rearFenderGeometry(side: number): THREE.BufferGeometry {
  const net = rearNet();
  const outer = part(net, REAR_SPLIT * 2);
  return pick(mergeGeometries([
    splitSkin(net, REAR_SPLIT * 2)[1],
    turnedEdge(outer, 'end', { thick: THICK, back: 0.022 }),
    turnedEdge(outer, 'first', { thick: THICK, back: 0.02 }),
    turnedEdge(outer, 'last', { thick: THICK }),
  ]), side);
}

/** The black bowls the lamps are set at the bottom of, both sides. */
export function lampBowls(): THREE.BufferGeometry {
  const { rim } = bezel();
  const at = (p: Vec3, k: number, z: number): Vec3 => [LAMP.x + (p[0] - LAMP.x) * k, LAMP.y + (p[1] - LAMP.y) * k, z];
  const ring = rim.map((p): Vec3 => {
    const a = Math.atan2(p[1] - LAMP.y, p[0] - LAMP.x);
    return [LAMP.x + Math.cos(a) * (LAMP.r + 0.001), LAMP.y + Math.sin(a) * (LAMP.r + 0.001), LAMP.z - 0.004];
  });
  const wall = rim.map((p): Vec3 => at(p, 0.95, Math.max(LAMP.z - 0.012, p[2] - 0.034)));
  const lip = rim.map((p): Vec3 => [p[0], p[1], p[2] - 0.0005]);
  return bothSides(netSkin([ring, wall, lip], { crease: 0.7 }));
}

/** The front cowl. */
export function cowlGeometry(): THREE.BufferGeometry {
  const net = fairNet(COWL, { along: 2, across: 2, sharpRows: [1, 2], sharpCols: [2] });
  return bothSides(mergeGeometries([netSkin(net, { crease: 0.5 }), turnedEdge(net, 'first', { back: 0.02 }), turnedEdge(net, 'end', { back: 0.02 })]));
}

/** Where the steering column comes up through the black cover: its height there, and how far ahead. */
const COLUMN = { y: 0.974, z: 0.4625, r: 0.052 } as const;
/** The cover's edge, from the middle at the back round to the middle at the front: lying on the tank (whose height at each is what is given), then up inside the cowl's side. */
const COVER_EDGE: readonly Vec3[] = [
  [0, 0.9725, 0.346], [0.034, 0.9715, 0.348], [0.060, 0.9665, 0.356], [0.079, 0.9565, 0.372], [0.090, 0.9430, 0.398], [0.095, 0.9320, 0.425], [0.098, 0.9210, 0.450],
  [0.1160, 0.9180, 0.4720], [0.1040, 0.9430, 0.4890], [0.0905, 0.9630, 0.5120], [0.074, 0.9780, 0.527], [0.044, 0.9870, 0.531], [0, 0.9880, 0.531],
];
/** How far the edge stands off the tank before it turns down into it: a clean line, not where two skins happen to cross. */
const COVER_LIP = 0.006;

/** The black cover round the steering column, between the cowl's top edge and the tank: what the bars come up out of. Rings, from the lip down into the tank in to the column. */
export function dashCoverGeometry(): THREE.BufferGeometry {
  const lip = COVER_EDGE.map(([x, y, z], i): Vec3 => [x, y + (i < 7 ? COVER_LIP : i === 7 ? 0.0140 : 0), z]);
  const inner = COVER_EDGE.map(([x, , z]): Vec3 => {
    const l = Math.hypot(x, z - COLUMN.z);
    return [(x / l) * COLUMN.r, COLUMN.y, COLUMN.z + ((z - COLUMN.z) / l) * COLUMN.r];
  });
  const mid = lip.map((p, i): Vec3 => [p[0] * 0.62 + inner[i][0] * 0.38, p[1] * 0.42 + (COLUMN.y + 0.003) * 0.58, p[2] * 0.62 + inner[i][2] * 0.38]);
  return bothSides(netSkin([lip.map(([x, y, z], i): Vec3 => (i === 7 ? [0.1215, 0.884, 0.4930] : [x, y - 0.018, z])), lip, mid, inner], { crease: 0.8 })); // its corner goes down in behind the nose cowl's edge, not straight down on to the tank
}

/**
 * The black cowl the instruments sit in (#2366): out of the nose cowl's top edge, forward of the bars and all they carry as they turn, and up and out to the
 * back of the dash's hood. Each row runs from the middle out to its open edge at the side; the first is round the hood, the last down inside the nose cowl.
 */
export const DASH_COWL: Net = [
  [[0, 1.1430, 0.5070], [0.033, 1.1420, 0.5060], [0.064, 1.1370, 0.5010], [0.088, 1.1265, 0.4905], [0.106, 1.1110, 0.4770], [0.1140, 1.0900, 0.4585], [0.1130, 1.0760, 0.4470]],
  [[0, 1.1320, 0.5270], [0.034, 1.1310, 0.5260], [0.066, 1.1255, 0.5210], [0.090, 1.1150, 0.5120], [0.107, 1.0990, 0.5000], [0.1130, 1.0790, 0.4850], [0.1110, 1.0660, 0.4750]],
  [[0, 1.0780, 0.5530], [0.034, 1.0770, 0.5525], [0.063, 1.0730, 0.5500], [0.083, 1.0670, 0.5440], [0.096, 1.0600, 0.5360], [0.1010, 1.0540, 0.5260], [0.1010, 1.0500, 0.5180]],
  [[0, 1.0280, 0.5560], [0.030, 1.0270, 0.5560], [0.054, 1.0250, 0.5550], [0.067, 1.0220, 0.5530], [0.074, 1.0190, 0.5510], [0.0770, 1.0165, 0.5490], [0.0780, 1.0150, 0.5470]],
  [[0, 0.9940, 0.5380], [0.030, 0.9935, 0.5380], [0.052, 0.9890, 0.5370], [0.064, 0.9860, 0.5360], [0.069, 0.9840, 0.5350], [0.0715, 0.9825, 0.5340], [0.0725, 0.9815, 0.5330]],
  [[0, 0.9800, 0.5300], [0.030, 0.9795, 0.5300], [0.052, 0.9760, 0.5290], [0.063, 0.9730, 0.5280], [0.068, 0.9710, 0.5270], [0.0700, 0.9700, 0.5260], [0.0710, 0.9690, 0.5250]],
];
export function dashCowlGeometry(): THREE.BufferGeometry {
  return bothSides(mergeGeometries([netSkin(DASH_COWL, { crease: 0.9, flip: true }), turnedEdge(DASH_COWL, 'last', { back: 0.006 })]));
}

/** The tank cover, right across. */
export function tankGeometry(): THREE.BufferGeometry {
  const net = fairNet(TANK, { along: 2, across: 2 });
  return bothSides(mergeGeometries([netSkin(net, { crease: 1.1 }), turnedEdge(net, 'end', { back: 0.02 })]));
}

/** One side cover. */
export function sidePanelGeometry(side: number): THREE.BufferGeometry {
  const net = fairNet(SIDE, { along: 2, across: 2 });
  return pick(mergeGeometries([netSkin(net), turnedEdge(net, 'end', { back: 0.02 }), turnedEdge(net, 'first'), turnedEdge(net, 'last')]), side);
}

/** The point on a side cover's skin at (z, y), and how far out it stands. */
export function sideAt(z: number, y: number): Vec3 {
  let best: Vec3 = [0.24, y, z];
  let near = Infinity;
  for (const p of fairNet(SIDE, { along: 6, across: 6 }).flat()) {
    const d = Math.hypot(p[1] - y, p[2] - z);
    if (d < near) [near, best] = [d, [p[0], y, z]];
  }
  return best;
}

/** Part of the seat's cover, closed underneath: the part you sit on, or (`back`) the part behind it. */
export function seatGeometry(back: boolean): THREE.BufferGeometry {
  const under = SEAT.map((row): Vec3[] => {
    const low = row[row.length - 1];
    return [...row, [low[0] - 0.02, low[1] - 0.004, low[2]], [0, Math.max(0.765, low[1] - 0.010), low[2]]];
  });
  const fine = fairNet(under, { along: 2, across: 2, sharpCols: [6, 7] });
  const net = back ? fine.slice(0, SEAT_SPLIT * 2 + 1) : fine.slice(SEAT_SPLIT * 2);
  // Cut from the whole cover's skin, so both parts are lit as the one surface they are.
  const whole = netSkin(fine);
  const cut = SEAT_SPLIT * 2 * (fine[0].length - 1) * 6; // two triangles to each cell, row by row
  const skin = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const all = Array.from(whole.getAttribute(name).array);
    skin.setAttribute(name, new THREE.Float32BufferAttribute(back ? all.slice(0, cut * 3) : all.slice(cut * 3), 3));
  }
  const cap = (row: readonly Vec3[], flip: boolean) => {
    const mid: Vec3 = [0, (row[0][1] + row[row.length - 1][1]) / 2, row[0][2]];
    return netSkin([row, row.map(() => mid)], { flip });
  };
  return bothSides(mergeGeometries([skin, cap(net[0], true), cap(net[net.length - 1], false)]));
}

/** The line the piping is sewn along, where the seat's top meets its sides, on the left, from the back to the front. */
export const seatSeam = (back: boolean): Vec3[] => {
  const line = fairNet(SEAT, { along: 2, across: 1 }).map((r) => r[3]);
  return back ? line.slice(0, SEAT_SPLIT * 2 + 1) : line.slice(SEAT_SPLIT * 2);
};

/** The footboard's trays with their front and back walls, one side: what the black under the paint is. */
export function trayGeometry(side: number): THREE.BufferGeometry {
  const front = fairNet([...SHIELD].reverse(), { along: 2, across: 1 });
  const rear = fairNet(REAR_SHIELD, { along: 2, across: 1 });
  const { y, inner, from, to, lip, low } = BOARD;
  const n = 6;
  const floor = Array.from({ length: n + 1 }, (_, i): Vec3[] => {
    const k = i / n;
    const x = to[0] + (from[0] - to[0]) * k;
    const z = to[1] + (from[1] - to[1]) * k;
    const zi = -0.232 + 0.468 * k;
    return [[inner - 0.03, y + 0.014, zi], [inner + 0.004, y + 0.002, zi], [inner + 0.05, y, zi], [x - 0.030, y, z], [x - 0.018, lip, z], [x - 0.004, lip, z], [x, low, z], [x - 0.016, low - 0.004, z]];
  });
  return pick(mergeGeometries([
    netSkin(front), turnedEdge(front, 'end', { back: 0.02 }), turnedEdge(front, 'start', { back: 0.01 }),
    netSkin(rear), turnedEdge(rear, 'end', { back: 0.02 }), turnedEdge(rear, 'start', { back: 0.01 }),
    netSkin(floor, { crease: 0.4 }),
  ]), side);
}

/** What shuts the seam between the tank's lower edge and the side cover's top one, looked down into from the seat: from under the one across to behind the other, back to front. */
const SEAM: Net = [
  [[0.136, 0.900, -0.092], [0.166, 0.884, -0.098]], [[0.146, 0.905, -0.060], [0.172, 0.902, -0.066]], [[0.153, 0.917, -0.044], [0.177, 0.915, -0.044]], [[0.167, 0.906, 0.000], [0.185, 0.906, -0.004]],
  [[0.182, 0.876, 0.062], [0.203, 0.869, 0.062]], [[0.197, 0.826, 0.142], [0.219, 0.817, 0.150]], [[0.209, 0.780, 0.225], [0.234, 0.769, 0.250]],
];

/** Strips in the dark behind the grooves round the seat, the tank and the side covers, so no light comes through them. */
export function grooveBacks(): THREE.BufferGeometry {
  return bothSides(mergeGeometries([
    behindEdge(fairNet(SEAT, { along: 2, across: 1 }), 'end', { deep: 0.014, over: 0.02 }), behindEdge(fairNet(TANK, { along: 2, across: 1 }), 'end', { deep: 0.010 }),
    behindEdge(fairNet(SIDE, { along: 2, across: 1 }), 'first', { deep: 0.012, over: 0.03 }), behindEdge(fairNet(TANK, { along: 1, across: 2 }), 'first', { deep: 0.012, over: 0.04 }),
    netSkin(fairNet(SEAM, { along: 2, across: 1 })), behindEdge(fairNet(FRONT, { along: 1, across: 2 }), 'last', { deep: 0.005, over: 0.014, from: 4, to: 9 }),
    behindEdge(fairNet(SEAT, { along: 1, across: 2 }), 'last', { deep: 0.010, over: 0.035 }),
  ]));
}

/** Where its mudguards end, and how near their lips come to the wheels' middles: clear of the tyres all round. */
export const BRUIN = {
  front: { to: Math.max(...FRONT.map((r) => r[7][2])) },
  rear: { to: Math.min(...REAR.map((r) => r[7][2])) },
  half: Math.max(...REAR.flat().map((p) => p[0])),
  archR: Math.min(...FRONT.map((r) => Math.hypot(r[7][1] - 0.3, r[7][2] - 0.62)), ...REAR.map((r) => Math.hypot(r[7][1] - 0.3, r[7][2] + 0.62))),
};
