// After a Suzuki LT50.
// The kids' quad's plastics, tank and seat, measured off fifteen photos of one refurbished machine of 1984 (#2336; the issue has the links), and
// its wheels, which the physics takes. The model was sold for years with the same mouldings; what changed was its colours and stickers. Where each
// camera stood was worked out from points marked in two or more of the photos and the two sides being mirror images; each line was then marked in
// two photos and met in space. The rule is the wheelbase, which the game builds at 1.24 m (and scales to 0.65 with the rest, quadSpecs.ts) and the
// published figure is 0.765 m, so the whole machine is built 1.621 times the real one. Metres, x out from the middle (the left side; the right
// is its mirror image), y up from the ground, z forward. The photos' machine is red where ours is pink. Pure geometry, no materials, so it can be
// tested in node.
//
// Each moulding is a net (detail/plastics.ts): rows from one end of it to the other, and in each row the same columns.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Vec3 } from './detail/moulded.ts';
import { bothSides, fairNet, netNormals, netSkin, turnedEdge, type Net, type NetSide, type SkinOpts } from './detail/plastics.ts';
import { SHARED_WHEELS } from './quadPhysics.ts';

/** The tyres: fat balloons, nearly as wide at the front as at the back (the other sport quads are 0.22 and 0.29). */
export const JUNIOR_TYRES = { front: 0.25, rear: 0.27 };
export const JUNIOR_WHEELS = { ...SHARED_WHEELS, y: 0.3, ...JUNIOR_TYRES }; // the shared layout, scaled down with the rest

/** The tyres' outer edges: nothing is wider than these. */
export const JUNIOR_TYRE_OUTER = { front: JUNIOR_WHEELS.x + JUNIOR_TYRES.front / 2, rear: JUNIOR_WHEELS.x + JUNIOR_TYRES.rear / 2 };

/** The real one's length for one of the game's: every published size times this. */
export const JUNIOR_SCALE = 1.24 / 0.765;

/** How thick the plastic is: what shows at its turned-under edges. */
const THICK = 0.006;

/** The front moulding's ridge, from its back over the tank to its top round the steering column, down its face to the plate between the mudguards and the lip in front: the middle first, then the ridge's edge. */
export const NOSE: Net = [
  [[0, 0.830, 0.258], [0.042, 0.827, 0.258], [0.062, 0.818, 0.258]],
  [[0, 0.874, 0.385], [0.036, 0.873, 0.385], [0.056, 0.866, 0.385]],
  [[0, 0.864, 0.486], [0.036, 0.863, 0.485], [0.054, 0.856, 0.482]],
  [[0, 0.757, 0.597], [0.034, 0.757, 0.597], [0.050, 0.750, 0.595]],
  [[0, 0.689, 0.652], [0.036, 0.687, 0.652], [0.058, 0.678, 0.648]],
  [[0, 0.632, 0.689], [0.049, 0.631, 0.689], [0.097, 0.624, 0.684]],
  [[0, 0.569, 0.725], [0.065, 0.569, 0.725], [0.126, 0.566, 0.725]],
];
/** The front mudguard with the side of the ridge above it and the leg shield behind the tyre, from the lip ahead, back over the tyre and down to the shield's foot: from the ridge outwards. */
export const FRONT: Net = [
  [[0.126, 0.566, 0.725], [0.144, 0.576, 0.746], [0.178, 0.619, 0.749], [0.264, 0.636, 0.763], [0.348, 0.634, 0.755], [0.405, 0.630, 0.729], [0.431, 0.617, 0.694]],
  [[0.097, 0.624, 0.684], [0.126, 0.624, 0.689], [0.159, 0.655, 0.697], [0.243, 0.678, 0.705], [0.332, 0.673, 0.697], [0.402, 0.651, 0.678], [0.436, 0.627, 0.656]],
  [[0.058, 0.678, 0.648], [0.097, 0.644, 0.652], [0.138, 0.655, 0.656], [0.219, 0.687, 0.652], [0.316, 0.686, 0.645], [0.400, 0.660, 0.637], [0.439, 0.629, 0.626]],
  [[0.050, 0.750, 0.595], [0.073, 0.688, 0.600], [0.122, 0.661, 0.600], [0.198, 0.691, 0.592], [0.303, 0.692, 0.587], [0.399, 0.662, 0.584], [0.443, 0.628, 0.584]],
  [[0.054, 0.856, 0.482], [0.076, 0.752, 0.494], [0.122, 0.676, 0.494], [0.198, 0.689, 0.486], [0.303, 0.686, 0.486], [0.399, 0.655, 0.481], [0.449, 0.610, 0.486]],
  [[0.056, 0.866, 0.385], [0.078, 0.770, 0.398], [0.125, 0.676, 0.397], [0.203, 0.673, 0.389], [0.308, 0.660, 0.389], [0.405, 0.632, 0.397], [0.455, 0.600, 0.425]],
  [[0.062, 0.818, 0.258], [0.085, 0.757, 0.272], [0.116, 0.667, 0.297], [0.195, 0.632, 0.311], [0.300, 0.608, 0.332], [0.397, 0.592, 0.357], [0.454, 0.580, 0.376]],
  [[0.099, 0.716, 0.260], [0.107, 0.678, 0.262], [0.128, 0.626, 0.256], [0.198, 0.576, 0.269], [0.295, 0.543, 0.300], [0.383, 0.535, 0.329], [0.431, 0.546, 0.334]],
  [[0.107, 0.647, 0.243], [0.120, 0.614, 0.237], [0.156, 0.567, 0.233], [0.220, 0.519, 0.245], [0.301, 0.498, 0.267], [0.371, 0.493, 0.289], [0.413, 0.504, 0.298]],
  [[0.130, 0.543, 0.216], [0.148, 0.527, 0.217], [0.186, 0.495, 0.220], [0.243, 0.462, 0.232], [0.308, 0.446, 0.248], [0.361, 0.443, 0.263], [0.399, 0.452, 0.272]],
  [[0.144, 0.478, 0.229], [0.162, 0.469, 0.224], [0.198, 0.438, 0.220], [0.251, 0.413, 0.224], [0.308, 0.400, 0.235], [0.357, 0.397, 0.245], [0.391, 0.400, 0.251]],
  [[0.156, 0.407, 0.220], [0.172, 0.397, 0.216], [0.206, 0.378, 0.211], [0.254, 0.362, 0.212], [0.308, 0.352, 0.220], [0.352, 0.347, 0.227], [0.384, 0.349, 0.232]],
  [[0.169, 0.345, 0.207], [0.182, 0.326, 0.204], [0.211, 0.311, 0.199], [0.254, 0.303, 0.199], [0.303, 0.298, 0.203], [0.340, 0.297, 0.206], [0.370, 0.308, 0.211]],
];
/** The tongue that runs back from it under the tank, to the bolt that holds it: from its back end forwards, top edge first. */
export const TONGUE: Net = [
  [[0.091, 0.631, 0.100], [0.092, 0.627, 0.102], [0.092, 0.624, 0.104]],
  [[0.097, 0.636, 0.126], [0.097, 0.623, 0.126], [0.097, 0.610, 0.126]],
  [[0.104, 0.640, 0.162], [0.104, 0.614, 0.162], [0.104, 0.589, 0.164]],
  [[0.107, 0.644, 0.203], [0.110, 0.603, 0.203], [0.115, 0.563, 0.203]],
  [[0.107, 0.647, 0.243], [0.117, 0.593, 0.232], [0.130, 0.543, 0.216]],
];
/** The steel tank between the bars and the seat, front to back: from the middle over its shoulder and down to its seam. */
export const TANK: Net = [
  [[0, 0.806, 0.312], [0.036, 0.800, 0.312], [0.056, 0.776, 0.312], [0.066, 0.712, 0.308], [0.069, 0.680, 0.300], [0.068, 0.655, 0.279]],
  [[0, 0.819, 0.262], [0.044, 0.816, 0.263], [0.063, 0.799, 0.265], [0.081, 0.735, 0.267], [0.096, 0.681, 0.262], [0.096, 0.644, 0.248]],
  [[0, 0.828, 0.178], [0.049, 0.824, 0.178], [0.081, 0.794, 0.178], [0.102, 0.734, 0.178], [0.115, 0.673, 0.178], [0.112, 0.636, 0.178]],
  [[0, 0.841, 0.081], [0.052, 0.835, 0.081], [0.086, 0.794, 0.081], [0.107, 0.738, 0.081], [0.123, 0.670, 0.081], [0.120, 0.631, 0.081]],
  [[0, 0.827, 0], [0.055, 0.819, 0], [0.089, 0.778, 0], [0.110, 0.721, 0], [0.128, 0.660, 0], [0.126, 0.627, 0]],
  [[0, 0.786, -0.081], [0.055, 0.778, -0.081], [0.091, 0.738, -0.081], [0.113, 0.697, -0.081], [0.130, 0.648, -0.078], [0.126, 0.629, -0.073]],
];
/** The seat, from its nose on the tank back, its front edge lying on the tank's shoulders: down between the knees, and up again to the piped panel at the back. The middle first, its lower edge last. */
export const SEAT: Net = [
  [[0, 0.834, 0.088], [0.049, 0.829, 0.087], [0.074, 0.814, 0.080], [0.085, 0.801, 0.070], [0.091, 0.788, 0.056]],
  [[0, 0.872, 0.049], [0.057, 0.869, 0.047], [0.095, 0.854, 0.041], [0.112, 0.822, 0.026], [0.098, 0.776, 0.013]],
  [[0, 0.879, 0.008], [0.065, 0.875, 0.006], [0.110, 0.854, 0], [0.132, 0.792, -0.013], [0.117, 0.730, -0.019]],
  [[0, 0.864, -0.065], [0.075, 0.861, -0.065], [0.123, 0.837, -0.068], [0.149, 0.752, -0.075], [0.136, 0.671, -0.076]],
  [[0, 0.832, -0.138], [0.081, 0.828, -0.138], [0.133, 0.802, -0.139], [0.159, 0.713, -0.141], [0.154, 0.644, -0.141]],
  [[0, 0.809, -0.195], [0.086, 0.806, -0.195], [0.141, 0.780, -0.198], [0.167, 0.697, -0.204], [0.162, 0.631, -0.207]],
  [[0, 0.791, -0.267], [0.091, 0.788, -0.267], [0.148, 0.764, -0.271], [0.173, 0.686, -0.276], [0.167, 0.627, -0.279]],
  [[0, 0.788, -0.340], [0.094, 0.785, -0.340], [0.152, 0.762, -0.340], [0.180, 0.688, -0.344], [0.172, 0.637, -0.344]],
  [[0, 0.794, -0.413], [0.097, 0.791, -0.413], [0.156, 0.770, -0.413], [0.185, 0.710, -0.412], [0.178, 0.653, -0.410]],
  [[0, 0.809, -0.486], [0.097, 0.806, -0.486], [0.156, 0.786, -0.486], [0.186, 0.732, -0.483], [0.182, 0.674, -0.481]],
  [[0, 0.819, -0.559], [0.094, 0.815, -0.559], [0.152, 0.798, -0.559], [0.183, 0.753, -0.556], [0.180, 0.704, -0.554]],
  [[0, 0.824, -0.624], [0.091, 0.820, -0.624], [0.144, 0.806, -0.624], [0.175, 0.767, -0.619], [0.173, 0.728, -0.618]],
  [[0, 0.817, -0.678], [0.084, 0.815, -0.678], [0.135, 0.801, -0.676], [0.162, 0.770, -0.669], [0.162, 0.747, -0.668]],
  [[0, 0.790, -0.726], [0.078, 0.790, -0.725], [0.122, 0.781, -0.721], [0.146, 0.765, -0.713], [0.149, 0.760, -0.708]],
];
/** The rear moulding, from the tail forwards over the tyre and down behind the engine to the tongue at the footrest: from the seat's edge outwards. */
export const REAR: Net = [
  [[0.126, 0.683, -0.806], [0.133, 0.676, -0.835], [0.146, 0.671, -0.867], [0.211, 0.674, -0.867], [0.292, 0.671, -0.864], [0.370, 0.660, -0.849], [0.425, 0.645, -0.815]],
  [[0.133, 0.754, -0.738], [0.146, 0.725, -0.759], [0.165, 0.699, -0.778], [0.227, 0.700, -0.775], [0.308, 0.692, -0.762], [0.389, 0.674, -0.746], [0.454, 0.645, -0.721]],
  [[0.156, 0.746, -0.668], [0.172, 0.713, -0.665], [0.195, 0.694, -0.665], [0.243, 0.699, -0.661], [0.316, 0.696, -0.655], [0.397, 0.676, -0.645], [0.460, 0.644, -0.640]],
  [[0.169, 0.707, -0.567], [0.182, 0.691, -0.567], [0.203, 0.681, -0.564], [0.251, 0.689, -0.559], [0.321, 0.689, -0.554], [0.399, 0.670, -0.548], [0.459, 0.634, -0.551]],
  [[0.170, 0.670, -0.475], [0.183, 0.665, -0.470], [0.203, 0.663, -0.465], [0.251, 0.670, -0.459], [0.321, 0.670, -0.454], [0.396, 0.647, -0.459], [0.447, 0.614, -0.490]],
  [[0.162, 0.642, -0.373], [0.178, 0.639, -0.370], [0.201, 0.634, -0.366], [0.251, 0.632, -0.370], [0.319, 0.624, -0.383], [0.389, 0.605, -0.413], [0.430, 0.584, -0.446]],
  [[0.156, 0.627, -0.279], [0.172, 0.618, -0.285], [0.198, 0.601, -0.295], [0.248, 0.579, -0.316], [0.314, 0.556, -0.345], [0.381, 0.540, -0.381], [0.418, 0.543, -0.399]],
  [[0.130, 0.636, -0.122], [0.149, 0.592, -0.175], [0.186, 0.551, -0.230], [0.243, 0.519, -0.269], [0.311, 0.498, -0.303], [0.373, 0.486, -0.337], [0.413, 0.501, -0.356]],
  [[0.133, 0.559, -0.162], [0.159, 0.530, -0.191], [0.195, 0.498, -0.227], [0.246, 0.470, -0.256], [0.311, 0.452, -0.285], [0.371, 0.443, -0.314], [0.413, 0.452, -0.329]],
  [[0.169, 0.470, -0.201], [0.185, 0.462, -0.211], [0.211, 0.443, -0.230], [0.253, 0.422, -0.251], [0.311, 0.405, -0.273], [0.368, 0.397, -0.298], [0.408, 0.400, -0.307]],
  [[0.167, 0.397, -0.225], [0.185, 0.391, -0.230], [0.211, 0.376, -0.242], [0.253, 0.362, -0.255], [0.310, 0.350, -0.270], [0.365, 0.345, -0.288], [0.402, 0.349, -0.293]],
  [[0.165, 0.329, -0.233], [0.183, 0.321, -0.237], [0.211, 0.310, -0.243], [0.253, 0.300, -0.251], [0.306, 0.290, -0.262], [0.350, 0.287, -0.273], [0.381, 0.292, -0.278]],
  [[0.172, 0.316, -0.162], [0.185, 0.310, -0.162], [0.211, 0.305, -0.162], [0.251, 0.298, -0.165], [0.297, 0.292, -0.172], [0.327, 0.289, -0.182], [0.344, 0.289, -0.191]],
  [[0.186, 0.316, -0.094], [0.198, 0.315, -0.091], [0.219, 0.313, -0.088], [0.251, 0.310, -0.088], [0.289, 0.306, -0.089], [0.314, 0.303, -0.097], [0.327, 0.302, -0.110]],
];
/** The deck across behind the seat, from under it back over the edge. */
export const TAIL: Net = [
  [[0, 0.786, -0.690], [0.073, 0.785, -0.690], [0.1445, 0.750, -0.704]],
  [[0, 0.772, -0.721], [0.073, 0.772, -0.721], [0.133, 0.754, -0.738]],
  [[0, 0.734, -0.765], [0.073, 0.734, -0.765], [0.131, 0.718, -0.772]],
  [[0, 0.694, -0.799], [0.073, 0.694, -0.799], [0.126, 0.683, -0.806]],
  [[0, 0.650, -0.804], [0.073, 0.650, -0.804], [0.130, 0.660, -0.817]],
];

const NOSE_FINE = { along: 2, across: 1 } satisfies SkinOpts;
const FRONT_FINE = { along: 2, across: 2 } satisfies SkinOpts;
const TANK_FINE = { along: 1, across: 2 } satisfies SkinOpts;
const SEAT_FINE = { along: 1, across: 2 } satisfies SkinOpts;
const REAR_FINE = { along: 2, across: 2, sharpRows: [11] } satisfies SkinOpts;

/** The nets as the photos are laid over them, for the tests and for whoever measures again. */
export const JUNIOR_NETS = { NOSE, FRONT, TONGUE, TANK, SEAT, REAR, TAIL } as const;

/** The filler cap on the tank's top, just ahead of the seat. */
export const JUNIOR_CAP = { y: 0.838, z: 0.150, r: 0.050 } as const;

/** Where the rider's hips go on the seat: this much under the anchor, which is where the eye and the hands are fixed from (metres in the game). */
export const JUNIOR_PERCH = { drop: 0.026 } as const;

// Skins ------------------------------------------------------------------------

const parts = (gs: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(gs.map((g) => {
  const o = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(o.attributes)) if (name !== 'position' && name !== 'normal') o.deleteAttribute(name);
  return o;
}));

type Edge = { thick?: number; back?: number; from?: number; to?: number };
/** A net that runs back along the machine: its faces are towards the inside of it, so its skin is turned over and its edges are read from the far end. */
const backwards = {
  skin: (net: Net, crease = 0.45): THREE.BufferGeometry => netSkin(net, { crease, flip: true }),
  turned(net: Net, side: NetSide, from = 0, to = Infinity): [Net, NetSide, number, number] {
    const n = net.length - 1;
    const over = [...net].reverse();
    if (side === 'first') return [over, 'last', from, to];
    if (side === 'last') return [over, 'first', from, to];
    return [over, side, to === Infinity ? 0 : n - to, n - from];
  },
  edge(net: Net, side: NetSide, { from, to, ...o }: Edge = {}): THREE.BufferGeometry {
    const [over, at, a, b] = backwards.turned(net, side, from, to);
    return turnedEdge(over, at, { thick: THICK, ...o, from: a, to: b });
  },
};
const forwards = {
  skin: (net: Net, crease = 0.45): THREE.BufferGeometry => netSkin(net, { crease }),
  edge: (net: Net, side: NetSide, o: Edge = {}): THREE.BufferGeometry => turnedEdge(net, side, { thick: THICK, ...o }),
};

const fineFront = (): Vec3[][] => fairNet(FRONT, FRONT_FINE);
const fineRear = (): Vec3[][] => fairNet(REAR, REAR_FINE);

/** The ridge between the front mudguards, both sides of it. */
export function noseGeometry(): THREE.BufferGeometry {
  const ridge = fairNet(NOSE, NOSE_FINE).reverse();
  const side = fineFront();
  for (const [i, row] of ridge.entries()) row[row.length - 1] = side[i][0]; // the very edge of the side below it, so there is no seam between them
  // Its back edge lies straight across the tank, turned down on to it.
  const lip = [0, -THICK, -THICK].map((down, k) => ridge[ridge.length - 1].map(([x, y, z]): Vec3 => [x, y + down * (k === 2 ? 1.6 : 1), z + (k === 2 ? 0.012 : 0)]));
  return parts([forwards.skin(ridge, 0.3), forwards.edge(ridge, 'first', { back: 0.02 }), netSkin(lip, { crease: 0.3 })].map(bothSides));
}

/** The left front mudguard, with the side of the ridge, the leg shield and the tongue under the tank. */
export function frontGeometry(): THREE.BufferGeometry {
  const front = fineFront();
  const tongue = fairNet(TONGUE, { along: 1, across: 1 });
  return parts([
    backwards.skin(front, 1.3), // one soft surface, with no crease in it
    backwards.edge(front, 'first', { back: 0.024 }), backwards.edge(front, 'end', { back: 0.024 }), backwards.edge(front, 'last', { back: 0.012 }),
    backwards.edge(front, 'start', { from: 12, back: 0.018 }), // down the back of the ridge and the shield
    forwards.skin(tongue), forwards.edge(tongue, 'first', { back: 0.010 }), forwards.edge(tongue, 'end', { back: 0.010 }),
  ]);
}

/** The tank, both sides of it. */
export function tankGeometry(): THREE.BufferGeometry {
  const tank = fairNet(TANK, TANK_FINE);
  return parts([backwards.skin(tank, 0.7), backwards.edge(tank, 'end', { thick: 0.012, back: 0.02 }), backwards.edge(tank, 'last', { back: 0.02 })].map(bothSides));
}

/** The seat, its lower edge turned under. */
export function seatGeometry(): THREE.BufferGeometry {
  const seat = fairNet(SEAT, SEAT_FINE);
  // Its underside, which shows when it is lifted off: dished, so its base plate lies on it inside the edge, and with the seat's own columns, so the
  // two close along the front with no crack between them.
  const under = seat.map((row, i): Vec3[] => {
    const [x, y, z] = row[row.length - 1];
    const floor = Math.max(i < 3 ? y - 0.004 : y + 0.006, 0.680); // lower at its steep nose, where the skin turns in close over it
    return i === 0 ? row : row.map((p, j): Vec3 => { const t = j / (row.length - 1); return j === row.length - 1 ? [x, y, z] : [x * t * 0.95, floor, p[2]]; });
  });
  return parts([forwards.skin(under, 0.5), backwards.skin(seat, 1.2), backwards.edge(seat, 'end', { thick: 0.008, back: 0.012, from: 3 }), backwards.edge(seat, 'last', { thick: 0.010, back: 0.03 })].map(bothSides));
}

/** The left side of the rear moulding: the mudguard and the panel down to the footrest. */
export function rearGeometry(): THREE.BufferGeometry {
  const rear = fineRear();
  return parts([forwards.skin(rear, 0.55), forwards.edge(rear, 'first', { back: 0.024 }), forwards.edge(rear, 'end', { back: 0.024 }), forwards.edge(rear, 'last', { back: 0.012 }), forwards.edge(rear, 'start', { from: 12, back: 0.016 })]);
}

/** The deck behind the seat, right across. */
export function tailGeometry(): THREE.BufferGeometry {
  const deck = fairNet(TAIL, { along: 1, across: 1 });
  return parts([backwards.skin(deck, 0.7), backwards.edge(deck, 'last', { back: 0.02 })].map(bothSides));
}

/** The black rubber flap screwed along the rear mudguard's back corner, from the tail round to half way up its side. */
export function flapGeometry(): THREE.BufferGeometry {
  const rear = fineRear();
  const out = netNormals(rear);
  const m = rear[0].length - 1;
  const line: [number, number][] = [...Array.from({ length: m - 2 }, (_, k): [number, number] => [0, k + 3]), ...[1, 2, 3, 4, 5, 6].map((i): [number, number] => [i, m])];
  const strip = line.map(([i, j], k): Vec3[] => {
    const [p, n] = [rear[i][j], out[i][j]];
    const q = i === 0 ? rear[1][j] : rear[i][j - 1]; // the point in from the edge
    const long = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1;
    const wide = 0.052 * Math.min(1, (line.length - 0.6 - k) / 4); // to nothing up the side
    const at = (a: 0 | 1 | 2, w: number, up: number) => p[a] + ((p[a] - q[a]) / long) * w + n[a] * up;
    const on = (w: number, up: number): Vec3 => [at(0, w, up), at(1, w, up) - Math.max(0, w) * 0.35, at(2, w, up)];
    return [on(-0.022, 0.0035), on(0, 0.0030), on(wide, -0.002)];
  });
  return netSkin(strip, { crease: 0.6 });
}
