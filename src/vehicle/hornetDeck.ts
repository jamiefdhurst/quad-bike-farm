import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry } from './quadGeometry.ts';
import { strip } from './quadPieces.ts';
import { type Vec3 } from './detail/moulded.ts';
import { behindEdge, bothSides, fairNet, netSkin, turnedEdge, type Net, type SkinOpts } from './detail/plastics.ts';

// The Hornet's plastics, tank and seat, measured off the photos of one machine of about 2001 as sold here (#2334; the issue has the links; the
// plastics are the same from the first one of 1988 to 2002). Where each camera stood was worked out from points marked in two or more of the
// photos and the two sides being mirror images; each line was then marked in two photos and met in space. The rule is the wheelbase, which the
// game builds at 1.24 m and the book gives as 1.100 m, so the whole machine is built 1.127 times the real one, as its wheels already were.
// Metres, x out from the middle (the left side; the right is its mirror image), y up from the ground, z forward. Pure geometry, no materials, so it
// can be tested in node.
//
// Each moulding is a net (detail/plastics.ts): rows from one end of it to the other, and in each row the same columns from the middle outwards.

/** How thick the plastic is: what shows at its turned-under edges. */
const THICK = 0.004;

/** The front mudguard, from its foot behind the wheel up over the arch and out to its blunt front: up its inner wall, over its flat top to the crease, and down the lip. */
export const GUARD: Net = [
  [[0.252, 0.565, 0.178], [0.272, 0.553, 0.180], [0.325, 0.545, 0.186], [0.375, 0.549, 0.190], [0.428, 0.575, 0.188], [0.456, 0.603, 0.212]],
  [[0.236, 0.636, 0.206], [0.250, 0.638, 0.200], [0.320, 0.640, 0.196], [0.380, 0.641, 0.194], [0.446, 0.645, 0.192], [0.466, 0.655, 0.226]],
  [[0.232, 0.718, 0.236], [0.246, 0.721, 0.229], [0.320, 0.723, 0.222], [0.385, 0.722, 0.217], [0.451, 0.716, 0.208], [0.464, 0.718, 0.250]],
  [[0.228, 0.790, 0.272], [0.242, 0.800, 0.264], [0.320, 0.806, 0.257], [0.385, 0.802, 0.254], [0.449, 0.790, 0.254], [0.460, 0.775, 0.284]],
  [[0.224, 0.838, 0.300], [0.238, 0.858, 0.292], [0.315, 0.877, 0.290], [0.385, 0.875, 0.293], [0.444, 0.860, 0.297], [0.454, 0.825, 0.311]],
  [[0.222, 0.862, 0.335], [0.236, 0.895, 0.332], [0.310, 0.917, 0.332], [0.383, 0.917, 0.333], [0.440, 0.905, 0.332], [0.450, 0.864, 0.346]],
  [[0.220, 0.853, 0.385], [0.233, 0.909, 0.385], [0.305, 0.927, 0.387], [0.380, 0.926, 0.388], [0.434, 0.915, 0.385], [0.444, 0.874, 0.388]],
  [[0.216, 0.820, 0.455], [0.229, 0.903, 0.455], [0.300, 0.917, 0.457], [0.372, 0.914, 0.458], [0.423, 0.901, 0.458], [0.434, 0.861, 0.462]],
  [[0.211, 0.798, 0.525], [0.223, 0.890, 0.525], [0.295, 0.901, 0.528], [0.362, 0.897, 0.532], [0.412, 0.885, 0.535], [0.422, 0.850, 0.540]],
  [[0.209, 0.826, 0.570], [0.217, 0.872, 0.577], [0.285, 0.880, 0.584], [0.350, 0.879, 0.590], [0.399, 0.873, 0.593], [0.408, 0.848, 0.598]],
  [[0.208, 0.826, 0.576], [0.214, 0.845, 0.585], [0.285, 0.845, 0.592], [0.350, 0.846, 0.598], [0.394, 0.846, 0.602], [0.405, 0.846, 0.602]],
];
const GUARD_FINE = { along: 2, across: 2, sharpCols: [1, 4], sharpRows: [9] } satisfies SkinOpts;

/** The floor between the mudguard's inner wall and the nose, that the tube runs along: its front lip first, from the nose outwards. */
export const FLOOR: Net = [
  [[0.147, 0.838, 0.395], [0.185, 0.840, 0.393], [0.221, 0.843, 0.391]],
  [[0.150, 0.848, 0.392], [0.185, 0.851, 0.389], [0.220, 0.853, 0.385]],
  [[0.136, 0.811, 0.450], [0.180, 0.818, 0.450], [0.216, 0.820, 0.455]],
  [[0.112, 0.768, 0.524], [0.165, 0.784, 0.525], [0.211, 0.798, 0.525]],
  [[0.110, 0.763, 0.532], [0.163, 0.779, 0.534], [0.209, 0.792, 0.535]],
  [[0.120, 0.744, 0.536], [0.165, 0.762, 0.540], [0.206, 0.777, 0.541]],
];

/** The ear off the back of it that is screwed to the frame, under the tube: back to front, from the top down. */
export const EAR: Net = [
  [[0.171, 0.778, 0.140], [0.172, 0.768, 0.138], [0.172, 0.757, 0.145]],
  [[0.171, 0.800, 0.190], [0.173, 0.765, 0.192], [0.174, 0.732, 0.205]],
  [[0.172, 0.824, 0.240], [0.175, 0.770, 0.240], [0.178, 0.706, 0.250]],
  [[0.222, 0.850, 0.318], [0.229, 0.785, 0.268], [0.234, 0.690, 0.224]],
];

/** The nose: from its top behind the lamp down the raised middle panel to the chin, and from the middle out over the crease and down the flank to the tube. */
export const NOSE: Net = [
  [[0, 0.967, 0.372], [0.055, 0.966, 0.374], [0.061, 0.957, 0.370], [0.138, 0.958, 0.275], [0.157, 0.914, 0.274], [0.170, 0.868, 0.273]],
  [[0, 0.945, 0.405], [0.058, 0.944, 0.407], [0.065, 0.934, 0.401], [0.143, 0.934, 0.345], [0.157, 0.896, 0.342], [0.167, 0.856, 0.335]],
  [[0, 0.910, 0.440], [0.066, 0.911, 0.442], [0.073, 0.904, 0.438], [0.147, 0.909, 0.425], [0.156, 0.872, 0.410], [0.150, 0.846, 0.396]],
  [[0, 0.869, 0.476], [0.077, 0.873, 0.481], [0.082, 0.872, 0.480], [0.128, 0.872, 0.486], [0.140, 0.843, 0.465], [0.140, 0.817, 0.440]],
  [[0, 0.837, 0.512], [0.066, 0.839, 0.514], [0.071, 0.839, 0.514], [0.104, 0.837, 0.515], [0.120, 0.811, 0.500], [0.127, 0.791, 0.485]],
  [[0, 0.804, 0.546], [0.054, 0.804, 0.547], [0.060, 0.804, 0.547], [0.082, 0.806, 0.552], [0.100, 0.786, 0.537], [0.112, 0.768, 0.524]],
  [[0, 0.786, 0.564], [0.046, 0.786, 0.565], [0.054, 0.786, 0.565], [0.071, 0.789, 0.567], [0.088, 0.774, 0.556], [0.100, 0.762, 0.546]],
  [[0, 0.757, 0.576], [0.045, 0.757, 0.576], [0.056, 0.757, 0.576], [0.071, 0.760, 0.575], [0.084, 0.756, 0.566], [0.096, 0.752, 0.556]],
];
const NOSE_FINE = { along: 2, across: 2, sharpCols: [1, 2, 3], sharpRows: [6] } satisfies SkinOpts;
/** The part of the nose's fine net its mesh vent fills: between these rows, from the middle to the raised panel's edge. */
const VENT = { rows: [6, 10], cols: [0, 2] } as const;

/** The tank and its cover, from the seat's front forward to the nose: the middle first, its lower edge along the tube last. */
export const TANK: Net = [
  [[0, 0.950, -0.028], [0.050, 0.944, -0.026], [0.085, 0.924, -0.021], [0.112, 0.870, -0.030], [0.132, 0.800, -0.054], [0.152, 0.712, -0.080]],
  [[0, 0.970, 0.020], [0.055, 0.965, 0.022], [0.094, 0.948, 0.020], [0.125, 0.880, 0.010], [0.146, 0.815, -0.002], [0.166, 0.742, -0.015]],
  [[0, 0.980, 0.090], [0.060, 0.974, 0.090], [0.105, 0.960, 0.085], [0.137, 0.895, 0.075], [0.155, 0.840, 0.068], [0.172, 0.784, 0.062]],
  [[0, 0.973, 0.175], [0.065, 0.970, 0.175], [0.118, 0.962, 0.172], [0.146, 0.912, 0.165], [0.160, 0.868, 0.160], [0.172, 0.822, 0.155]],
  [[0, 0.956, 0.273], [0.070, 0.956, 0.273], [0.136, 0.958, 0.270], [0.155, 0.914, 0.270], [0.163, 0.890, 0.270], [0.170, 0.866, 0.270]],
];
const TANK_FINE = { along: 2, across: 2, sharpCols: [2] } satisfies SkinOpts;
/** Ahead of it, down in the well behind the nose's top that the column comes up out of. */
const WELL: Net = [
  [[0, 0.955, 0.262], [0.070, 0.955, 0.262], [0.134, 0.955, 0.262], [0.160, 0.902, 0.258]],
  [[0, 0.944, 0.335], [0.055, 0.944, 0.335], [0.098, 0.942, 0.320], [0.156, 0.898, 0.335]],
  [[0, 0.930, 0.400], [0.050, 0.930, 0.400], [0.066, 0.928, 0.385], [0.105, 0.910, 0.395]],
  [[0, 0.920, 0.424], [0.050, 0.920, 0.424], [0.070, 0.910, 0.420], [0.106, 0.898, 0.418]], // up under the nose's own skin, so nothing is seen through between them
];
/** Its filler cap, on the crown behind the bars. */
export const HORNET_CAP = { y: 0.9735, z: 0.175, lean: 0.03 } as const;

/** The seat, up the back of the tank and back to the tail: the middle first, the lower edge last. The real one's dish is 5 cm deeper; it is filled, as a rider sits at a fixed height. */
export const SEAT: Net = [
  [[0, 0.815, -0.748], [0.070, 0.815, -0.748], [0.115, 0.814, -0.745], [0.138, 0.813, -0.740], [0.147, 0.812, -0.736], [0.150, 0.811, -0.733]],
  [[0, 0.888, -0.722], [0.065, 0.887, -0.722], [0.105, 0.878, -0.720], [0.128, 0.855, -0.716], [0.141, 0.835, -0.713], [0.150, 0.812, -0.712]],
  [[0, 0.899, -0.660], [0.070, 0.898, -0.660], [0.110, 0.889, -0.660], [0.136, 0.862, -0.660], [0.147, 0.820, -0.660], [0.150, 0.780, -0.660]],
  [[0, 0.903, -0.560], [0.075, 0.902, -0.560], [0.118, 0.893, -0.560], [0.144, 0.862, -0.560], [0.152, 0.812, -0.560], [0.152, 0.764, -0.560]],
  [[0, 0.903, -0.450], [0.078, 0.902, -0.450], [0.122, 0.893, -0.450], [0.150, 0.858, -0.450], [0.158, 0.805, -0.450], [0.160, 0.755, -0.450]],
  [[0, 0.902, -0.330], [0.078, 0.901, -0.330], [0.124, 0.891, -0.330], [0.154, 0.850, -0.330], [0.163, 0.785, -0.330], [0.166, 0.720, -0.330]],
  [[0, 0.903, -0.220], [0.076, 0.902, -0.220], [0.120, 0.891, -0.220], [0.151, 0.845, -0.220], [0.163, 0.765, -0.220], [0.167, 0.688, -0.220]],
  [[0, 0.908, -0.140], [0.070, 0.906, -0.140], [0.111, 0.893, -0.140], [0.142, 0.838, -0.140], [0.158, 0.750, -0.140], [0.164, 0.670, -0.140]],
  [[0, 0.922, -0.085], [0.060, 0.918, -0.084], [0.097, 0.902, -0.083], [0.126, 0.840, -0.086], [0.146, 0.768, -0.092], [0.158, 0.702, -0.100]],
  [[0, 0.946, -0.040], [0.050, 0.940, -0.038], [0.084, 0.921, -0.031], [0.111, 0.868, -0.038], [0.131, 0.798, -0.062], [0.152, 0.708, -0.088]],
];
const SEAT_FINE = { along: 2, across: 2, sharpRows: [1] } satisfies SkinOpts;
/** The piped seam across the seat's knees, from the tank's end down its side, and the top edge of the silver panel along its back. */
export const SEAT_PIPING: readonly Vec3[] = [[0.088, 0.918, -0.030], [0.090, 0.900, -0.080], [0.120, 0.879, -0.150], [0.146, 0.858, -0.226], [0.158, 0.822, -0.281], [0.164, 0.775, -0.323], [0.166, 0.728, -0.345]];
export const SEAT_PANEL: readonly Vec3[] = [[0.164, 0.748, -0.399], [0.156, 0.790, -0.462], [0.151, 0.820, -0.525], [0.144, 0.846, -0.586], [0.133, 0.862, -0.648], [0.118, 0.873, -0.715]];

/** The rear mudguard, tail first and down to its foot ahead of the wheel: from the ledge beside the seat out over its crown to the crease, the step below it and the lip. */
export const WING: Net = [
  [[0.192, 0.790, -0.765], [0.222, 0.822, -0.766], [0.255, 0.853, -0.767], [0.400, 0.841, -0.776], [0.426, 0.830, -0.779], [0.436, 0.817, -0.780]],
  [[0.156, 0.804, -0.735], [0.200, 0.812, -0.735], [0.262, 0.830, -0.735], [0.398, 0.814, -0.728], [0.428, 0.804, -0.732], [0.446, 0.793, -0.737]],
  [[0.150, 0.778, -0.650], [0.210, 0.800, -0.650], [0.290, 0.814, -0.650], [0.397, 0.800, -0.652], [0.438, 0.790, -0.650], [0.460, 0.782, -0.650]],
  [[0.150, 0.764, -0.550], [0.210, 0.795, -0.550], [0.300, 0.813, -0.550], [0.411, 0.800, -0.550], [0.449, 0.787, -0.550], [0.470, 0.776, -0.550]],
  [[0.158, 0.756, -0.450], [0.215, 0.788, -0.450], [0.305, 0.807, -0.450], [0.428, 0.796, -0.445], [0.463, 0.781, -0.447], [0.481, 0.767, -0.448]],
  [[0.165, 0.737, -0.385], [0.220, 0.768, -0.385], [0.310, 0.788, -0.385], [0.434, 0.768, -0.389], [0.465, 0.757, -0.395], [0.482, 0.744, -0.400]],
  [[0.183, 0.714, -0.370], [0.235, 0.732, -0.358], [0.315, 0.737, -0.350], [0.431, 0.713, -0.351], [0.458, 0.706, -0.364], [0.474, 0.695, -0.376]],
  [[0.210, 0.655, -0.345], [0.255, 0.655, -0.325], [0.325, 0.652, -0.315], [0.420, 0.640, -0.313], [0.440, 0.638, -0.325], [0.452, 0.634, -0.335]],
  [[0.238, 0.570, -0.300], [0.275, 0.570, -0.288], [0.335, 0.570, -0.283], [0.402, 0.572, -0.285], [0.420, 0.578, -0.295], [0.430, 0.582, -0.305]],
  [[0.259, 0.500, -0.262], [0.285, 0.498, -0.260], [0.335, 0.502, -0.262], [0.386, 0.512, -0.267], [0.398, 0.521, -0.272], [0.408, 0.533, -0.278]],
];
const WING_FINE = { along: 2, across: 2, sharpCols: [3, 4], sharpRows: [1] } satisfies SkinOpts;

/** The tail between them behind the seat, with the flange turned down at its back: from the flange forwards under the seat. */
export const TAIL: Net = [
  [[0, 0.744, -0.774], [0.100, 0.744, -0.774], [0.170, 0.748, -0.772], [0.186, 0.756, -0.770]],
  [[0, 0.776, -0.766], [0.100, 0.776, -0.766], [0.170, 0.778, -0.766], [0.192, 0.790, -0.765]],
  [[0, 0.802, -0.742], [0.100, 0.802, -0.742], [0.140, 0.803, -0.740], [0.156, 0.804, -0.735]],
  [[0, 0.790, -0.650], [0.100, 0.790, -0.650], [0.135, 0.786, -0.650], [0.150, 0.778, -0.650]],
];
const TAIL_FINE = { along: 2, across: 1, sharpRows: [1, 2] } satisfies SkinOpts;

/** The panel under the seat's side, one with the rear mudguard: back to front, from the seat's edge down. */
export const SIDE: Net = [
  [[0.165, 0.737, -0.385], [0.183, 0.714, -0.370], [0.210, 0.655, -0.345]],
  [[0.167, 0.722, -0.340], [0.176, 0.676, -0.333], [0.190, 0.614, -0.322]],
  [[0.167, 0.702, -0.280], [0.170, 0.655, -0.278], [0.178, 0.608, -0.274]],
  [[0.166, 0.684, -0.215], [0.168, 0.645, -0.215], [0.171, 0.606, -0.218]],
  [[0.164, 0.668, -0.148], [0.164, 0.645, -0.152], [0.166, 0.612, -0.166]],
];

const parts = (geos: readonly THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)));

/** The left front mudguard, with the plastic's thickness all round its lip. */
export function guardGeometry(): THREE.BufferGeometry {
  const fine = fairNet(GUARD, GUARD_FINE);
  return parts([netSkin(fine, { crease: 0.45 }), turnedEdge(fine, 'end', { thick: THICK }), turnedEdge(fine, 'first', { thick: THICK }), turnedEdge(fine, 'last', { thick: THICK, back: 0.006 })]);
}

/** The left rear mudguard. */
export function wingGeometry(): THREE.BufferGeometry {
  const fine = fairNet(WING, WING_FINE);
  return parts([netSkin(fine, { crease: 0.45 }), turnedEdge(fine, 'end', { thick: THICK }), turnedEdge(fine, 'first', { thick: THICK }), turnedEdge(fine, 'last', { thick: THICK, back: 0.006 })]);
}

/** The middle of the front moulding: the nose with a gap for its mesh vent, the floor either side of it and the two ears. */
export function noseGeometry(): THREE.BufferGeometry {
  const nose = fairNet(NOSE, NOSE_FINE);
  const floor = fairNet(FLOOR, { along: 2, across: 1, sharpRows: [1, 4] });
  const ear = fairNet(EAR, { along: 2, across: 2 });
  return parts([
    netSkin(nose, { crease: 0.4, gap: VENT }), turnedEdge(nose, 'last', { thick: THICK }), turnedEdge(nose, 'first', { thick: THICK, back: 0.008, to: 4 }),
    netSkin(floor, { crease: 0.5 }), turnedEdge(floor, 'last', { thick: THICK, back: 0.006 }),
    netSkin(ear, { crease: 0.6 }), turnedEdge(ear, 'end', { thick: 0.003, back: 0.005 }), turnedEdge(ear, 'first', { thick: 0.003, back: 0.004 }),
  ].map(bothSides));
}

/** The vent's outline in space: its top middle, top corner, bottom corner and bottom middle, for the mesh across it. */
export function ventCorners(): { top: Vec3; topOut: Vec3; lowOut: Vec3; low: Vec3 } {
  const nose = fairNet(NOSE, NOSE_FINE);
  const [r0, r1] = VENT.rows;
  return { top: nose[r0][0], topOut: nose[r0][VENT.cols[1]], lowOut: nose[r1][VENT.cols[1]], low: nose[r1][0] };
}

/** The tank, its front edge tucked in under the nose's down either side, and the well ahead of it that the column comes up out of. */
export function tankGeometry(): THREE.BufferGeometry {
  const tank = fairNet(TANK, TANK_FINE);
  return parts([netSkin(tank, { crease: 0.45 }), turnedEdge(tank, 'end', { thick: 0.003, back: 0.010 }), turnedEdge(tank, 'last', { thick: 0.003, back: 0.004, to: 4 }), behindEdge(tank, 'last', { deep: 0.004, under: 0.010, over: 0.022, from: 5 }), turnedEdge(tank, 'first', { thick: 0.005, back: 0.004 }), netSkin(fairNet(WELL, { along: 1, across: 1 }))].map(bothSides));
}

/** The seat, its lower edge turned under. */
export function seatGeometry(): THREE.BufferGeometry {
  const fine = fairNet(SEAT, SEAT_FINE);
  // Its front end tucks in under the tank's, so no light shows between them.
  const front = fine[fine.length - 1];
  const tucked = [front, front.map(([x, y, z]): Vec3 => [Math.max(0, x - 0.010), y - 0.010 * (x < 0.09 ? 1 : 0.3), z + 0.030])];
  const seam = new THREE.CatmullRomCurve3(SEAT_PIPING.map((p) => new THREE.Vector3(...p))).getPoints(16);
  return parts([strip(sweepGeometry(seam, 0.0030, { radial: 6 })), netSkin(fine, { crease: 0.7 }), netSkin(tucked), turnedEdge(fine, 'end', { thick: 0.006, back: 0.02 }), turnedEdge(fine, 'first', { thick: 0.006, back: 0.02 })].map(bothSides));
}

/** The tail behind the seat, with its flange. */
export function tailGeometry(): THREE.BufferGeometry {
  const fine = fairNet(TAIL, TAIL_FINE);
  return parts([netSkin(fine, { crease: 0.5 }), turnedEdge(fine, 'first', { thick: THICK })].map(bothSides));
}

/** The left panel under the seat. */
export function sideGeometry(): THREE.BufferGeometry {
  const fine = fairNet(SIDE, { along: 2, across: 2 });
  return parts([netSkin(fine, { crease: 0.6 }), turnedEdge(fine, 'end', { thick: 0.003, back: 0.008 }), turnedEdge(fine, 'last', { thick: 0.003, back: 0.006 })]);
}

/** The silver at the seat's back end, round its three sides, just off the skin. */
export function seatBackGeometry(): THREE.BufferGeometry {
  const [end, top] = SEAT;
  const row = (t: number) => end.map(([x, y, z], i): Vec3 => [x + (top[i][0] - x) * t + (i > 2 ? 0.0024 : 0), y + (top[i][1] - y) * t + 0.0008, z + (top[i][2] - z) * t - 0.0030]);
  return bothSides(netSkin(fairNet([row(0), row(0.45), row(0.93)], { along: 1, across: 2 }), { crease: 0.7 }));
}
