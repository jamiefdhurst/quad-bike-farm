import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Vec3 } from './detail/moulded.ts';
import { behindEdge, bothSides, fairNet, gapPlate, netSkin, turnedEdge, type Net, type NetSide, type SkinOpts } from './detail/plastics.ts';

// The Adder's plastics and seat, measured off the photos of one restored machine of 1992 (#2335; the issue has the links). The mouldings are the
// ones sold from 1987 to 1992; what changed over those years is its paint, its arms and what is under it. Where each camera stood was worked out
// from points marked in two or more of the photos and the two sides being mirror images; each line was then marked in two photos and met in
// space. The rule is the wheelbase, which the game builds at 1.24 m and the published figure is 1.280 m, so the whole machine is built 0.969
// times the real one, as its wheels already were. Metres, x out from the middle (the left side; the right is its mirror image), y up from the
// ground, z forward. The photos' machine is yellow where ours is orange, so the yellow below is the orange. Pure geometry, no materials, so it
// can be tested in node.
//
// Each moulding is a net (detail/plastics.ts): rows from one end of it to the other, and in each row the same columns.

/** How thick the plastic is: what shows at its turned-under edges. */
const THICK = 0.004;

/** The blue nose, from its chin up its flat face to the join below the bars: the middle first, then the edge of its openings, the crease, and down its side to the seam with the yellow. */
export const NOSE: Net = [
  [[0, 0.577, 0.770], [0.045, 0.577, 0.770], [0.080, 0.578, 0.768], [0.095, 0.580, 0.764], [0.099, 0.585, 0.760], [0.101, 0.590, 0.757]],
  [[0, 0.622, 0.764], [0.045, 0.622, 0.764], [0.080, 0.621, 0.762], [0.096, 0.618, 0.758], [0.101, 0.612, 0.752], [0.104, 0.606, 0.746]],
  [[0, 0.650, 0.726], [0.045, 0.650, 0.726], [0.084, 0.649, 0.726], [0.099, 0.646, 0.724], [0.104, 0.638, 0.715], [0.107, 0.630, 0.707]],
  [[0, 0.690, 0.656], [0.045, 0.690, 0.656], [0.086, 0.689, 0.656], [0.099, 0.691, 0.655], [0.107, 0.679, 0.647], [0.113, 0.667, 0.641]],
  [[0, 0.742, 0.590], [0.045, 0.742, 0.590], [0.085, 0.741, 0.588], [0.100, 0.740, 0.587], [0.113, 0.722, 0.570], [0.122, 0.706, 0.556]],
  [[0, 0.797, 0.537], [0.045, 0.797, 0.537], [0.084, 0.795, 0.535], [0.098, 0.793, 0.531], [0.116, 0.762, 0.517], [0.130, 0.732, 0.505]],
  [[0, 0.842, 0.500], [0.045, 0.841, 0.500], [0.083, 0.836, 0.499], [0.094, 0.830, 0.493], [0.119, 0.792, 0.472], [0.138, 0.757, 0.455]],
  [[0, 0.872, 0.462], [0.045, 0.870, 0.462], [0.080, 0.863, 0.458], [0.090, 0.855, 0.451], [0.117, 0.817, 0.428], [0.140, 0.782, 0.410]],
];
const NOSE_FINE = { along: 2, across: 1, sharpCols: [2, 3], sharpRows: [1, 3] } satisfies SkinOpts;
/** The part of the nose's fine net its three openings fill. */
const VENT = { rows: [6, 12], cols: [0, 2] } as const;

/** The blue top behind that join, up to its crest behind the bars' column. */
export const CREST: Net = [
  [[0, 0.872, 0.460], [0.045, 0.870, 0.460], [0.080, 0.863, 0.456], [0.090, 0.855, 0.449], [0.117, 0.817, 0.426], [0.140, 0.782, 0.408]],
  [[0, 0.902, 0.425], [0.045, 0.899, 0.423], [0.072, 0.888, 0.412], [0.084, 0.877, 0.400], [0.108, 0.846, 0.384], [0.126, 0.818, 0.374]],
  [[0, 0.930, 0.388], [0.045, 0.925, 0.380], [0.068, 0.913, 0.364], [0.080, 0.903, 0.348], [0.089, 0.896, 0.328], [0.095, 0.889, 0.310]],
];
const CREST_FINE = { along: 2, across: 1, sharpCols: [3] } satisfies SkinOpts;

/** The yellow front moulding's body, from its tip beside the nose back to its split under the seat: from the seam, the tank's shoulder or the seat's edge out to its free edge or the root of the mudguard. */
export const FRONT: Net = [
  [[0.100, 0.596, 0.758], [0.101, 0.591, 0.757], [0.101, 0.585, 0.756], [0.100, 0.578, 0.753]],
  [[0.107, 0.630, 0.707], [0.112, 0.622, 0.713], [0.118, 0.612, 0.720], [0.123, 0.599, 0.726]],
  [[0.113, 0.667, 0.641], [0.128, 0.660, 0.652], [0.146, 0.650, 0.665], [0.158, 0.641, 0.673]],
  [[0.122, 0.706, 0.556], [0.150, 0.700, 0.568], [0.180, 0.692, 0.580], [0.202, 0.677, 0.591]],
  [[0.130, 0.732, 0.505], [0.160, 0.724, 0.512], [0.195, 0.714, 0.520], [0.226, 0.692, 0.530]],
  [[0.138, 0.757, 0.455], [0.165, 0.748, 0.468], [0.200, 0.738, 0.478], [0.243, 0.704, 0.485]],
  [[0.140, 0.782, 0.410], [0.158, 0.772, 0.425], [0.180, 0.760, 0.440], [0.205, 0.733, 0.455]],
  [[0.126, 0.818, 0.376], [0.142, 0.797, 0.385], [0.158, 0.775, 0.393], [0.178, 0.750, 0.400]],
  [[0.108, 0.855, 0.342], [0.130, 0.822, 0.340], [0.150, 0.785, 0.337], [0.165, 0.742, 0.332]],
  [[0.093, 0.889, 0.305], [0.120, 0.845, 0.300], [0.145, 0.790, 0.285], [0.162, 0.712, 0.262]],
  [[0.087, 0.905, 0.245], [0.117, 0.850, 0.235], [0.143, 0.788, 0.220], [0.164, 0.700, 0.205]],
  [[0.083, 0.908, 0.180], [0.112, 0.850, 0.165], [0.140, 0.785, 0.150], [0.160, 0.712, 0.130]],
  [[0.100, 0.838, 0.076], [0.118, 0.800, 0.077], [0.138, 0.755, 0.078], [0.155, 0.714, 0.080]],
  [[0.101, 0.800, 0.025], [0.118, 0.765, 0.024], [0.132, 0.730, 0.022], [0.142, 0.694, 0.020]],
  [[0.104, 0.766, -0.022], [0.120, 0.735, -0.022], [0.133, 0.702, -0.021], [0.143, 0.669, -0.020]],
];
const FRONT_FINE = { along: 2, across: 2 } satisfies SkinOpts;

/** The front mudguard, from its lip ahead over its brow and down behind the tyre to its foot: from its root on the body outwards. */
export const GUARD: Net = [
  [[0.243, 0.704, 0.485], [0.310, 0.708, 0.462], [0.382, 0.704, 0.438], [0.446, 0.686, 0.402], [0.472, 0.670, 0.376]],
  [[0.205, 0.733, 0.455], [0.300, 0.724, 0.434], [0.378, 0.717, 0.412], [0.446, 0.702, 0.384], [0.478, 0.664, 0.362]],
  [[0.178, 0.750, 0.400], [0.280, 0.713, 0.378], [0.372, 0.705, 0.358], [0.438, 0.683, 0.338], [0.479, 0.650, 0.345]],
  [[0.165, 0.742, 0.332], [0.270, 0.678, 0.316], [0.367, 0.668, 0.304], [0.435, 0.645, 0.295], [0.477, 0.622, 0.324]],
  [[0.162, 0.712, 0.262], [0.250, 0.620, 0.262], [0.348, 0.605, 0.256], [0.420, 0.598, 0.262], [0.465, 0.584, 0.298]],
  [[0.164, 0.660, 0.236], [0.240, 0.557, 0.228], [0.335, 0.550, 0.224], [0.405, 0.554, 0.237], [0.452, 0.562, 0.278]],
  [[0.172, 0.575, 0.232], [0.240, 0.502, 0.216], [0.320, 0.496, 0.210], [0.388, 0.512, 0.220], [0.440, 0.540, 0.255]],
];
const GUARD_FINE = { along: 2, across: 2 } satisfies SkinOpts;

/** The tank's top under the yellow, from the well behind the bars back to the seat: the middle first, its shoulder last. */
export const TOP: Net = [
  // Its front lip runs on to a finger's width from the blue, as the real one's does to its column: ours stands further forward, with the bars.
  [[0, 0.915, 0.376], [0.045, 0.911, 0.367], [0.074, 0.900, 0.347], [0.0965, 0.881, 0.314]],
  [[0, 0.904, 0.325], [0.045, 0.903, 0.322], [0.078, 0.899, 0.314], [0.093, 0.888, 0.305]],
  [[0, 0.912, 0.245], [0.045, 0.911, 0.245], [0.074, 0.909, 0.245], [0.087, 0.904, 0.245]],
  [[0, 0.920, 0.180], [0.045, 0.919, 0.180], [0.071, 0.915, 0.180], [0.083, 0.908, 0.180]],
  [[0, 0.921, 0.125], [0.045, 0.920, 0.125], [0.072, 0.913, 0.122], [0.090, 0.888, 0.120]],
  [[0, 0.914, 0.092], [0.045, 0.912, 0.092], [0.073, 0.900, 0.092], [0.098, 0.862, 0.100]],
];

/**
 * The seat, front to back: up the back of the tank, narrow between the knees and out to a broad T at the back. The middle first, its lower edge last.
 * Its edges are the real one's. Its top dips to 0.873 and not to the photos' 0.82, as that is where the riders sit, which is not moved here.
 */
export const SEAT: Net = [
  [[0, 0.880, 0.108], [0.045, 0.880, 0.108], [0.070, 0.876, 0.108], [0.085, 0.869, 0.107], [0.094, 0.858, 0.106]],
  [[0, 0.914, 0.078], [0.045, 0.913, 0.078], [0.070, 0.904, 0.080], [0.090, 0.872, 0.078], [0.100, 0.838, 0.075]],
  [[0, 0.918, 0.020], [0.048, 0.917, 0.020], [0.076, 0.906, 0.020], [0.096, 0.860, 0.022], [0.101, 0.800, 0.025]],
  [[0, 0.900, -0.035], [0.050, 0.898, -0.035], [0.080, 0.888, -0.035], [0.102, 0.830, -0.030], [0.104, 0.766, -0.022]],
  [[0, 0.886, -0.095], [0.055, 0.884, -0.095], [0.088, 0.872, -0.095], [0.114, 0.800, -0.095], [0.118, 0.712, -0.095]],
  [[0, 0.877, -0.150], [0.060, 0.875, -0.150], [0.096, 0.862, -0.150], [0.128, 0.770, -0.160], [0.138, 0.662, -0.166]],
  [[0, 0.874, -0.200], [0.064, 0.872, -0.200], [0.101, 0.858, -0.200], [0.133, 0.760, -0.200], [0.140, 0.644, -0.200]],
  [[0, 0.873, -0.270], [0.070, 0.871, -0.270], [0.112, 0.856, -0.270], [0.145, 0.775, -0.270], [0.152, 0.660, -0.270]],
  [[0, 0.873, -0.330], [0.080, 0.871, -0.330], [0.128, 0.856, -0.330], [0.157, 0.790, -0.330], [0.162, 0.684, -0.332]],
  [[0, 0.874, -0.385], [0.095, 0.872, -0.385], [0.150, 0.857, -0.385], [0.176, 0.805, -0.388], [0.182, 0.722, -0.392]],
  [[0, 0.876, -0.440], [0.120, 0.874, -0.440], [0.178, 0.860, -0.440], [0.202, 0.825, -0.436], [0.203, 0.765, -0.442]],
  [[0, 0.879, -0.500], [0.135, 0.877, -0.500], [0.195, 0.863, -0.500], [0.226, 0.845, -0.500], [0.224, 0.808, -0.500]],
  [[0, 0.879, -0.570], [0.135, 0.878, -0.570], [0.192, 0.869, -0.570], [0.232, 0.851, -0.570], [0.234, 0.842, -0.575]],
  [[0, 0.876, -0.625], [0.128, 0.875, -0.625], [0.178, 0.864, -0.620], [0.212, 0.846, -0.615], [0.226, 0.838, -0.615]],
  [[0, 0.862, -0.665], [0.118, 0.861, -0.665], [0.155, 0.852, -0.657], [0.182, 0.840, -0.648], [0.196, 0.832, -0.640]],
  [[0, 0.828, -0.684], [0.112, 0.828, -0.682], [0.145, 0.827, -0.672], [0.166, 0.826, -0.662], [0.176, 0.825, -0.655]],
];
const SEAT_FINE = { along: 1, across: 2 } satisfies SkinOpts;

/** The rear moulding's side, from the split back under the seat, down to its point behind the engine, out over the front of the tyre and back along the mudguard to the tail: from the seat's edge outwards. */
export const REAR: Net = [
  [[0.104, 0.766, -0.022], [0.115, 0.742, -0.022], [0.125, 0.718, -0.021], [0.135, 0.693, -0.020], [0.143, 0.669, -0.020]],
  [[0.118, 0.712, -0.095], [0.126, 0.692, -0.094], [0.134, 0.670, -0.093], [0.140, 0.648, -0.092], [0.145, 0.626, -0.091]],
  [[0.138, 0.662, -0.166], [0.142, 0.640, -0.165], [0.146, 0.618, -0.163], [0.148, 0.597, -0.161], [0.148, 0.575, -0.160]],
  [[0.140, 0.644, -0.200], [0.146, 0.618, -0.204], [0.149, 0.590, -0.210], [0.148, 0.560, -0.217], [0.145, 0.530, -0.225]],
  [[0.152, 0.660, -0.270], [0.158, 0.622, -0.272], [0.160, 0.580, -0.275], [0.155, 0.540, -0.278], [0.145, 0.500, -0.280]],
  [[0.162, 0.684, -0.332], [0.176, 0.650, -0.325], [0.190, 0.618, -0.317], [0.203, 0.585, -0.310], [0.212, 0.556, -0.303]],
  [[0.172, 0.704, -0.365], [0.205, 0.680, -0.345], [0.240, 0.645, -0.320], [0.270, 0.600, -0.295], [0.290, 0.545, -0.277]],
  [[0.182, 0.722, -0.392], [0.235, 0.712, -0.362], [0.290, 0.668, -0.325], [0.340, 0.598, -0.290], [0.366, 0.524, -0.277]],
  [[0.203, 0.765, -0.442], [0.265, 0.760, -0.395], [0.335, 0.720, -0.350], [0.388, 0.645, -0.305], [0.424, 0.551, -0.274]],
  [[0.224, 0.808, -0.500], [0.275, 0.808, -0.445], [0.345, 0.778, -0.395], [0.412, 0.708, -0.340], [0.443, 0.640, -0.303]],
  [[0.234, 0.836, -0.545], [0.285, 0.840, -0.500], [0.355, 0.823, -0.455], [0.425, 0.772, -0.405], [0.450, 0.732, -0.368]],
  [[0.234, 0.842, -0.580], [0.290, 0.856, -0.555], [0.360, 0.846, -0.525], [0.427, 0.812, -0.480], [0.453, 0.774, -0.440]],
  [[0.222, 0.836, -0.625], [0.288, 0.863, -0.620], [0.358, 0.854, -0.600], [0.426, 0.830, -0.575], [0.450, 0.785, -0.560]],
  [[0.178, 0.850, -0.712], [0.275, 0.869, -0.692], [0.350, 0.856, -0.675], [0.427, 0.838, -0.660], [0.454, 0.802, -0.648]],
];
const REAR_FINE = { along: 2, across: 2, sharpCols: [3] } satisfies SkinOpts;

/** The deck between them behind the seat, from the seat back to the edge. */
export const TAIL: Net = [
  [[0, 0.822, -0.655], [0.090, 0.822, -0.655], [0.165, 0.822, -0.640], [0.222, 0.836, -0.625]],
  [[0, 0.830, -0.690], [0.090, 0.830, -0.690], [0.160, 0.831, -0.684], [0.204, 0.844, -0.664]],
  [[0, 0.856, -0.715], [0.090, 0.856, -0.715], [0.150, 0.853, -0.714], [0.178, 0.850, -0.712]],
];
/** The lip turned down right across the back: its top edge and its bottom one, from the middle out. */
export const LIP: Net = [
  [[0, 0.856, -0.715], [0.090, 0.856, -0.715], [0.178, 0.850, -0.712], [0.275, 0.869, -0.692], [0.350, 0.856, -0.675], [0.427, 0.838, -0.660], [0.454, 0.802, -0.648]],
  [[0, 0.803, -0.717], [0.090, 0.803, -0.717], [0.194, 0.800, -0.712], [0.268, 0.820, -0.688], [0.345, 0.816, -0.670], [0.423, 0.806, -0.655], [0.456, 0.796, -0.646]],
];

/** The nets as the photos are laid over them, for the tests and for whoever measures again. */
export const ADDER_NETS = { NOSE, CREST, FRONT, GUARD, TOP, SEAT, REAR, TAIL, LIP } as const;

/** The filler cap, in its bowl. */
export const ADDER_CAP = { y: 0.890, z: 0.182, r: 0.056, deep: 0.034 } as const;

// Skins ------------------------------------------------------------------------

const parts = (gs: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(gs.map((g) => {
  const o = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(o.attributes)) if (name !== 'position' && name !== 'normal') o.deleteAttribute(name);
  return o;
}));

// These nets run back along the machine and outwards, so their faces are towards the inside of it: their skins are turned over, and their edges read from the far end.
const skin = (net: Net, crease = 0.45): THREE.BufferGeometry => netSkin(net, { crease, flip: true });
type Edge = { thick?: number; back?: number; from?: number; to?: number };
/** The net from its far end, with the edge and the part of it that is meant there. */
function turnedOver(net: Net, side: NetSide, from = 0, to = Infinity): [Net, NetSide, number, number] {
  const n = net.length - 1;
  const over = [...net].reverse();
  if (side === 'first') return [over, 'last', from, to];
  if (side === 'last') return [over, 'first', from, to];
  return [over, side, to === Infinity ? 0 : n - to, n - from];
}
function edge(net: Net, side: NetSide, { from, to, ...o }: Edge = {}): THREE.BufferGeometry {
  const [over, at, a, b] = turnedOver(net, side, from, to);
  return turnedEdge(over, at, { thick: THICK, ...o, from: a, to: b });
}
/** What keeps the light out of the groove along an edge. */
function behind(net: Net, side: NetSide, { from, to, ...o }: { deep?: number; under?: number; over?: number; from?: number; to?: number } = {}): THREE.BufferGeometry {
  const [over, at, a, b] = turnedOver(net, side, from, to);
  return behindEdge(over, at, { deep: 0.006, under: 0.010, over: 0.012, ...o, from: a, to: b });
}

/** The nearest point to `p` on a line of points. */
function onLine(p: Vec3, line: readonly Vec3[]): Vec3 {
  let [best, near]: [Vec3, number] = [p, Infinity];
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const ab = [0, 1, 2].map((k) => b[k] - a[k]);
    const long = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
    const t = Math.min(1, Math.max(0, [0, 1, 2].reduce((sum, k) => sum + (p[k] - a[k]) * ab[k], 0) / long));
    const at: Vec3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
    const d = Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
    if (d < near) [best, near] = [at, d];
  }
  return best;
}
const fineFront = (): Vec3[][] => fairNet(FRONT, FRONT_FINE);
/** Where the mudguard's root is on the front moulding: its fine rows from the lip to behind the tyre. */
const ROOT = { from: 10, to: 18 } as const;

/** The nose's skin with its opening, down to the join with the yellow, and the blue top behind it. */
export function noseGeometry(): THREE.BufferGeometry {
  const nose = fairNet(NOSE, NOSE_FINE);
  const crest = fairNet(CREST, CREST_FINE);
  const { rows, cols } = VENT;
  return parts([
    netSkin(nose, { crease: 0.24, flip: true, gap: VENT }), edge(nose, 'first', { back: 0.014 }), edge(nose, 'end', { back: 0.004 }), edge(nose, 'last', { back: 0.004 }),
    // The plastic's thickness round the openings.
    edge(nose.slice(rows[0], rows[1] + 1).map((r) => r.slice(cols[1], cols[1] + 2)), 'start', { back: 0.004 }),
    edge(nose.slice(rows[1], rows[1] + 2).map((r) => r.slice(0, cols[1] + 1)), 'first', { back: 0.004 }), edge(nose.slice(rows[0] - 1, rows[0] + 1).map((r) => r.slice(0, cols[1] + 1)), 'last', { back: 0.004 }),
    skin(crest, 0.4), edge(crest, 'end', { back: 0.004 }), edge(crest, 'last', { back: 0.010 }), edge(crest, 'first', { back: 0.003 }),
  ].map(bothSides));
}

/** The opening's left edge from its top down, for the slats across it and the mesh between them. */
export function ventEdge(): Vec3[] {
  const nose = fairNet(NOSE, NOSE_FINE);
  return nose.slice(VENT.rows[0], VENT.rows[1] + 1).map((r) => r[VENT.cols[1]]).reverse();
}

/** A flat plate let into a skin, lit as part of it: what faces up on the plate takes its light's direction from the skin round it, the nearest most, so no edge or triangle of it shows. */
function litAs(plate: THREE.BufferGeometry, round: THREE.BufferGeometry): THREE.BufferGeometry {
  const [p, n, q, m] = [plate.attributes.position, plate.attributes.normal, round.attributes.position, round.attributes.normal];
  const sum = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    if (n.getY(i) < 0.8) continue; // the hole's walls
    sum.set(0, 0, 0);
    for (let j = 0; j < q.count; j++) for (const s of [1, -1]) {
      if (m.getY(j) < 0.8) continue;
      const near = ((p.getX(i) - s * q.getX(j)) ** 2 + (p.getY(i) - q.getY(j)) ** 2 + (p.getZ(i) - q.getZ(j)) ** 2 + 1e-7) ** -2;
      sum.x += s * m.getX(j) * near;
      sum.y += m.getY(j) * near;
      sum.z += m.getZ(j) * near;
    }
    sum.normalize();
    n.setXYZ(i, sum.x, sum.y, sum.z);
  }
  return plate;
}

/** The yellow of the front moulding but for its mudguards: down either side of the nose, over the tank and back under the seat, with the bowl its cap is in. */
export function bodyGeometry(): THREE.BufferGeometry {
  const front = fineFront();
  const inner = front.map((r) => r[0]);
  const top = fairNet(TOP, { along: 2, across: 1 }).map((r): Vec3[] => [...r.slice(0, -1), onLine(r[r.length - 1], inner)]);
  // The bowl's plate is made facing you and laid flat: x stays, up becomes forward.
  const gap = { rows: [2, 6], cols: [0, 2] } as const;
  const tipped = [...top].reverse().map((r) => r.map(([x, y, z]): Vec3 => [x, -z, y]));
  const C = ADDER_CAP;
  const plate = gapPlate(tipped, gap, [{ x: 0, y: -C.z, w: C.r * 2, h: C.r * 2, r: C.r * 0.98, round: 6 }], C.deep).rotateX(-Math.PI / 2);
  const turned = netSkin(tipped, { crease: 0.5, gap, flip: false }).rotateX(-Math.PI / 2);
  const bowl = litAs(plate, turned);
  return parts([
    ...[
      skin(front), edge(front, 'end', { to: ROOT.from }), edge(front, 'end', { from: ROOT.to }), edge(front, 'first', { back: 0.004 }), edge(front, 'last', { back: 0.004 }), edge(front, 'start', { from: 24, back: 0.004 }),
      turned, edge(top, 'first', { back: 0.012 }),
    ].map(bothSides),
    bowl,
  ]);
}

/** The dark behind the seams: between the blue and the yellow, and down the split under the seat, and along the seat's edge. */
export function seamGeometry(): THREE.BufferGeometry {
  const front = fineFront();
  // Behind the blue top, round the bars' column, there is a floor to look down on, and the bowl has one under the cap.
  const [crest, top] = [fairNet(CREST, { along: 1, across: 1 })[2], TOP[0]];
  const row = (r: readonly Vec3[], drop: number, dz: number, side: Vec3) => [...r.map(([x, y, z]): Vec3 => [x, y - drop, z + dz]), side];
  const ends = [crest[0], crest[1], crest[2], crest[4]];
  const well = netSkin([row(ends, 0.021, 0.022, [0.103, 0.848, 0.352]), row(ends, 0.040, -0.004, [0.099, 0.864, 0.325]), row(top, 0.040, 0.004, [0.095, 0.868, 0.318]), row(top, 0.010, -0.006, [0.094, 0.872, 0.306])], { crease: 0.4 });
  const C = ADDER_CAP;
  const floor = new THREE.CircleGeometry(C.r + 0.003, 14, 0, Math.PI).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(0, C.y - 0.0125, C.z).toNonIndexed();
  return parts([well, floor, behind(front, 'start', { to: 16 }), behind(front, 'last'), behind(front, 'start', { from: 24, over: 0.004 }), behind(fairNet(CREST, CREST_FINE), 'first', { over: 0.014 }), behind(fineRear(), 'start', { deep: 0.005, over: 0.014, to: 24 }), behind(fairNet(TAIL, { along: 1, across: 1 }), 'first', { deep: 0.004, over: 0.020 })].map(bothSides));
}

/** The rubber ring that fills the gap round the filler's neck, up the wall of its bowl. */
export function capRing(): THREE.BufferGeometry {
  const C = ADDER_CAP;
  return new THREE.LatheGeometry([[0.0556, 0.0225], [0.0500, 0.0165], [0.0445, 0.002], [0.0400, -0.001]].map(([r, y]) => new THREE.Vector2(r, y)), 24).translate(0, C.y, C.z);
}

/** The left front mudguard, on the front moulding's own edge at its root. */
export function guardGeometry(): THREE.BufferGeometry {
  const root = fineFront().map((r) => r[r.length - 1]);
  const guard = fairNet(GUARD, GUARD_FINE).map((r, i) => (i <= ROOT.to - ROOT.from ? [root[ROOT.from + i], ...r.slice(1)] : r));
  return parts([skin(guard), edge(guard, 'end'), edge(guard, 'first'), edge(guard, 'last', { back: 0.006 }), edge(guard, 'start', { from: ROOT.to - ROOT.from, back: 0.008 })]);
}

/** The seat, its lower edge turned under. */
export function seatGeometry(): THREE.BufferGeometry {
  const fine = fairNet(SEAT, SEAT_FINE);
  // Its front end goes in under the tank's back edge, so that nothing shows between them.
  const tuck = [fine[0].map(([x, y, z]): Vec3 => [x * 0.96, y - 0.006, z + 0.026]), fine[0]];
  return parts([skin(fine, 0.7), skin(tuck), edge(fine, 'end', { thick: 0.005, back: 0.02 }), edge(fine, 'first', { thick: 0.006, back: 0.02 }), edge(fine, 'last', { thick: 0.005, back: 0.02 })].map(bothSides));
}

/** The strap a passenger holds, across the seat ahead of the pad and down over both its edges, lying on it all the way. */
export function strapGeometry(): THREE.BufferGeometry {
  const fine = fairNet(SEAT, SEAT_FINE);
  const [a, b] = [fine[10], fine[11]]; // the seat runs straight between these two rows, so a line between them is on it
  const line = (t: number, up: number): Vec3[] => a.map((p, j): Vec3 => {
    const on = (k: number, c: 0 | 1 | 2) => a[k][c] + (b[k][c] - a[k][c]) * t;
    const at = (k: number): Vec3 => [on(k, 0), on(k, 1), on(k, 2)];
    const [q, from, to] = [at(j), at(Math.max(0, j - 1)), at(Math.min(a.length - 1, j + 1))];
    const [dx, dy] = [to[0] - from[0], j === 0 ? 0 : to[1] - from[1]];
    const long = Math.hypot(dx, dy);
    return [q[0] - (dy / long) * up, q[1] + (dx / long) * up, q[2]];
  });
  return bothSides(skin([line(0.24, -0.001), line(0.26, 0.0042), line(0.74, 0.0042), line(0.76, -0.001)], 0.5));
}

const fineRear = (): Vec3[][] => fairNet(REAR, REAR_FINE);
/** The left side of the rear moulding: the panel under the seat and the mudguard. */
export function rearGeometry(): THREE.BufferGeometry {
  const fine = fineRear();
  return parts([skin(fine, 0.9), edge(fine, 'end'), edge(fine, 'first', { back: 0.004 }), edge(fine, 'start', { back: 0.010, to: 24 })]); // (soft enough to run round the hollow beside the seat in one)
}

/** The deck behind the seat and the lip turned down right across the back. */
export function tailGeometry(): THREE.BufferGeometry {
  const rear = fineRear();
  const along = [...fairNet(TAIL, { along: 2, across: 2 })[4].slice(0, -1), ...rear[rear.length - 1]]; // the lip's top edge is the deck's and the mudguards' own
  const lip = fairNet(LIP, { along: 1, across: 2 });
  const low = along.map((p): Vec3 => {
    const under = onLine([p[0], p[1] - 0.05, p[2]], lip[1]);
    return p[0] >= 0.178 ? under : [p[0], 0.8015, -0.7165];
  });
  const mid = along.map((p, i): Vec3 => [(p[0] + low[i][0]) / 2, (p[1] + low[i][1]) / 2, (p[2] + low[i][2]) / 2 - 0.0015]);
  const drop = [along, mid, low];
  const deck = fairNet(TAIL, { along: 2, across: 2 });
  const side = rear.map((r) => r[0]);
  const welded = deck.map((r): Vec3[] => [...r.slice(0, -1), onLine(r[r.length - 1], side)]);
  return parts([skin(welded), edge(welded, 'first', { back: 0.006 }), skin(drop, 0.7), edge(drop, 'last', { back: 0.008 })].map(bothSides));
}
