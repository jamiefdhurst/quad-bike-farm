// After a Kawasaki Mule 4010.
// The UTV's numbers (TODO 99, measured again in #2344): a farm side-by-side, the Ridgeback Yak 4010. Every point is off photos of an ordinary two-seater of
// 2009 to 2012 from both sides, both front corners, ahead and behind, whose cameras were worked out from the published wheelbase (1,870 mm); the two sides agree to
// about a centimetre. In the model's own frame (ground at y 0, +z forward, +x the driver's left; the driver sits on the right, at -x, as in Britain; the real one is
// left-hand drive). Pure numbers and a few pure functions, no materials, so a test can check them.
//
// What the game fixes: its wheels stand 9 cm further apart fore and aft than the real one's and are 10 cm taller, so everything round each axle is measured from
// that axle and the 9 cm is in the cab. The seats, your eye, the wheel and the bed's seat stay where they were (tests/fixedPoints.json), which puts the seat 22 cm
// lower and, with the rear hoop and the bed's front wall behind it, 32 cm further back than the real one's.
import type { FloorFeet } from './footMarks.ts';

export const YAK_WHEELS = { x: 0.66, z: 0.98, radius: 0.34, front: 0.21, rear: 0.26, rim: 0.16 };

type Pt = readonly [number, number];
/** The value of a line of [at, value] points at `x`, straight between them and level past its ends. */
export function onLine(line: readonly Pt[], x: number): number {
  const up = line[0][0] <= line[line.length - 1][0] ? line : line.slice().reverse();
  if (x <= up[0][0]) return up[0][1];
  for (let i = 1; i < up.length; i++) if (x <= up[i][0]) return up[i - 1][1] + ((up[i][1] - up[i - 1][1]) * (x - up[i - 1][0])) / (up[i][0] - up[i - 1][0]);
  return up[up.length - 1][1];
}

/** The bonnet's middle line, [z, y], from its back edge over the nose; half its width along it; and its lower edge, beside the grille and over it. */
export const YAK_CROWN: readonly Pt[] = [[0.745, 1.196], [0.79, 1.187], [0.903, 1.167], [1.035, 1.138], [1.17, 1.096], [1.295, 1.044], [1.352, 1.006], [1.382, 0.966]];
export const YAK_BONNET_HALF: readonly Pt[] = [[0.745, 0.445], [1.035, 0.43], [1.3, 0.405], [1.4, 0.392]];
/** The nose's front: how far forward it is at each height, [y, z], in the middle; it falls back by `turn` at its sides. */
export const YAK_FRONT: readonly Pt[] = [[1.006, 1.352], [0.966, 1.382], [0.93, 1.396], [0.88, 1.402], [0.815, 1.4], [0.755, 1.39], [0.735, 1.38]];
export const YAK_NOSE = {
  turn: 0.028, seam: 0.862, foot: 0.735,
  grille: { w: 0.6, h: 0.142, y: 0.876, lip: 0.962 },
  lamp: { x: 0.49, y: 0.884, r: 0.054, z: 1.325, panel: { x: 0.504, w: 0.19, h: 0.128 } },
};
/** The wings either side of the bonnet: the crease along each one's outer top edge [z, y], how far out it is [z, x], and the back edge down to the mudguard [y, z]. */
export const YAK_WING: Record<'crease' | 'out' | 'back' | 'face', readonly Pt[]> = {
  crease: [[0.729, 1.158], [0.85, 1.140], [0.946, 1.122], [1.053, 1.080], [1.19, 1.040], [1.306, 0.994]],
  out: [[0.729, 0.695], [1.306, 0.622]],
  back: [[1.158, 0.729], [1.062, 0.725], [0.936, 0.690], [0.86, 0.682]],
  face: [[0.994, 1.306], [0.942, 1.326], [0.864, 1.319], [0.79, 1.31], [0.765, 1.306]],
};
/** The bonnet as loft stations (z, width, bottom, top) just inside its skin: what stands under it is held to them (yakBay.ts, tests/yakBay.test.js). */
export const YAK_BONNET = [
  { z: 0.76, w: 0.88, y0: 1.0, y1: 1.186 },
  { z: 1.035, w: 0.85, y0: 0.94, y1: 1.13 },
  { z: 1.295, w: 0.79, y0: 0.86, y1: 1.036 },
];
/** The black tub under the bonnet that everything in its bay stands on. */
export const YAK_BODY = [
  { z: 0.74, w: 0.86, y0: 0.62, y1: 1.02 },
  { z: 1.0, w: 0.84, y0: 0.62, y1: 0.97 },
  { z: 1.3, w: 0.76, y0: 0.66, y1: 0.87 },
];
export const YAK_HOOD_E = 4; // the loft's squareness

/** The height of a loft's top at (x, z), between its stations (linear between them): so things standing on it stand on it. */
export function loftTop(stations: { z: number; w: number; y0: number; y1: number }[], x: number, z: number, e = 4): number {
  const ordered = stations.slice().sort((a, b) => a.z - b.z);
  let k = 0;
  let a = ordered[0];
  let b = ordered[ordered.length - 1];
  for (let i = 0; i < ordered.length - 1; i++) {
    if (z >= ordered[i].z && z <= ordered[i + 1].z) {
      a = ordered[i];
      b = ordered[i + 1];
      k = (z - a.z) / (b.z - a.z);
    }
  }
  const lerp = (p: number, q: number): number => p + (q - p) * k;
  const w = lerp(a.w, b.w);
  const y0 = lerp(a.y0, b.y0);
  const y1 = lerp(a.y1, b.y1);
  const u = Math.min(1, Math.abs(x) / (w / 2)) ** e;
  return (y0 + y1) / 2 + ((y1 - y0) / 2) * (1 - u) ** (1 / e);
}

/** The mudguards, station by station from front to back: the outline along the top [z, y] and the lip over the tyre below it [z, y]. */
export const YAK_FLARES: Record<'front' | 'rear', { top: readonly Pt[]; lip: readonly Pt[]; in: number; out: number; bolts: readonly number[] }> = {
  front: {
    top: [[1.284, 0.802], [1.21, 0.838], [1.135, 0.873], [1.029, 0.940], [0.895, 0.960], [0.789, 0.941], [0.684, 0.893], [0.656, 0.833], [0.630, 0.680], [0.596, 0.560], [0.561, 0.440]],
    lip: [[1.281, 0.705], [1.205, 0.706], [1.13, 0.742], [1.046, 0.784], [0.90, 0.803], [0.786, 0.788], [0.722, 0.715], [0.690, 0.642], [0.645, 0.575], [0.612, 0.505], [0.578, 0.440]],
    in: 0.615, out: 0.772, bolts: [0.09, 0.56],
  },
  // The tyres are 5 cm taller over the axle than the real one's and the springs let the bed 9 cm down on them, so the lips are 4 cm higher than the photos'.
  rear: {
    top: [[-0.611, 0.712], [-0.70, 0.792], [-0.758, 0.843], [-0.886, 0.866], [-1.06, 0.886], [-1.241, 0.906], [-1.325, 0.858], [-1.403, 0.808], [-1.375, 0.722], [-1.347, 0.638]],
    lip: [[-0.613, 0.690], [-0.70, 0.688], [-0.758, 0.725], [-0.886, 0.775], [-1.06, 0.790], [-1.19, 0.786], [-1.255, 0.745], [-1.285, 0.700], [-1.292, 0.665], [-1.297, 0.638]],
    in: 0.638, out: 0.79, bolts: [0.27, 0.62],
  },
};

/** The bumper across its left half: each column's [x, its top's height, its lowest edge, how far forward]; and its two legs down to the bar between them. */
export const YAK_BUMPER: { columns: readonly (readonly [number, number, number, number])[]; leg: Record<'top' | 'foot' | 'y' | 'z', Pt>; bar: { y: number; z: number; half: number } } = {
  columns: [[0, 0.718, 0.592, 1.502], [0.217, 0.718, 0.592, 1.503], [0.245, 0.795, 0.590, 1.503], [0.365, 0.786, 0.575, 1.505], [0.385, 0.782, 0.580, 1.497], [0.5, 0.770, 0.628, 1.437], [0.612, 0.758, 0.674, 1.380], [0.638, 0.752, 0.688, 1.336], [0.662, 0.744, 0.702, 1.297]],
  leg: { top: [0.199, 0.330], foot: [0.193, 0.358], y: [0.605, 0.383], z: [1.490, 1.318] },
  bar: { y: 0.373, z: 1.306, half: 0.345 },
};

/** The dash as a section [z, y], from under the bonnet's back edge over the cowl and down its face to its foot, the same right across. */
export const YAK_DASH_SECTION: readonly Pt[] = [[0.735, 1.176], [0.72, 1.189], [0.70, 1.196], [0.66, 1.197], [0.62, 1.192], [0.575, 1.179], [0.53, 1.158], [0.506, 1.138], [0.490, 1.112], [0.481, 1.082], [0.478, 1.05], [0.478, 1.022], [0.496, 1.012], [0.496, 0.91], [0.482, 0.895], [0.488, 0.868], [0.56, 0.862], [0.735, 0.862]];
/** The dash's stations as a loft: z, width, bottom, top. */
export const YAK_DASH = [
  { z: 0.48, w: 1.3, y0: 0.87, y1: 1.06 },
  { z: 0.53, w: 1.3, y0: 0.87, y1: 1.158 },
  { z: 0.70, w: 1.3, y0: 0.87, y1: 1.196 },
];

/** The cab: the windscreen, the cage's front hoop (its feet on the mudguards, leaning back) and rear hoop, and the screen behind the seat. */
export const YAK_CAB = {
  glass: { base: [1.215, 0.70], top: [1.865, 0.338], half: 0.585 }, // [y, z] of the glass's lower and upper edges, and its half width
  pillar: { x: 0.68, foot: [0.86, 1.119], head: [1.897, 0.511], r: 0.0225 }, // the front hoop's foot and top, [y, z]
  rear: { z: -0.548, x: 0.632, foot: 0.425, top: 1.897, r: 0.0255 }, // the rear hoop
  rail: { x: 0.45, r: 0.0215 },
  net: { y0: 1.208, y1: 1.842, half: 0.592, cut: 0.085, z: -0.582 }, // the screen behind the seat
};
/** The passenger's grab handle: [y, how far back off the hoop's leg]. */
export const YAK_GRAB: readonly Pt[] = [[1.672, 0], [1.612, -0.062], [1.552, -0.078], [1.462, -0.055], [1.437, 0]];
export const YAK_ROOF = [
  { z: 0.575, w: 1.30, y0: 1.913, y1: 1.924 },
  { z: 0.53, w: 1.38, y0: 1.913, y1: 1.931 },
  { z: 0.25, w: 1.39, y0: 1.913, y1: 1.939 },
  { z: -0.31, w: 1.39, y0: 1.913, y1: 1.939 },
  { z: -0.59, w: 1.38, y0: 1.913, y1: 1.931 },
  { z: -0.635, w: 1.30, y0: 1.913, y1: 1.924 },
];

/** The floor's top, the sill's section and how far it runs, and the guard ahead of each rear tyre. */
export const YAK_FLOOR = 0.435;
export const YAK_SILL = { x: 0.655, half: 0.045, y0: 0.335, y1: 0.437, front: 0.572, back: -0.6 };
export const YAK_QUARTER: readonly Pt[] = [[-0.474, 0.43], [-0.594, 0.43], [-0.672, 0.60], [-0.755, 0.672], [-0.612, 0.70]];

/** The bench: its cushion's top at the seats' own height, the back's band, and the boxes under it. */
export const YAK_SEAT = { half: 0.575, top: 0.762, under: 0.598, front: 0.055, back: -0.40, rest: { y0: 0.86, y1: 1.255, z: -0.43, lean: 0.12, thick: 0.085 }, box: 0.55 };

/** The door nets: a frame and a mesh between the wing's back edge and the rear hoop at each side, swinging out from the front. */
export const YAK_DOOR = { x: 0.69, y0: 0.93, y1: 1.33, front: 0.655, rear: -0.5, open: 1.35 };

/** The bed: its sides' outer face, the front wall, the tailgate (the hinge is behind it) and the floor's height, all as in the model's frame. */
export const YAK_BED = { half: 0.645, front: -0.64, gate: -1.64, floorY: 0.765, hinge: { y: 0.66, z: -1.64 }, rail: 1.068, foot: 0.745 };

/** The lamps under the bed's back corners and the bar they stand on. */
export const YAK_TAIL = { y: 0.672, z: -1.575, x: 0.535, plateW: 1.24, housing: 0.2 };

/** The tow hitch under the tailgate: a receiver plate and a ball. */
export const YAK_HITCH = { y: 0.42, z: -1.6 };

/** Where the girls' feet go in each seat (npc/carFeet.ts): on the floor, near enough that her shins don't lean through her wellies, and at the wheel on the two pedals. */
export const YAK_FEET: Record<string, FloorFeet> = {
  riderAnchor: { x: -0.355, z: 0.42, apart: 0.075, kneesOut: 0.06, up: 0.065, tilt: 0.6 },
  seatMid: { x: 0, z: 0.34, apart: 0.08, kneesOut: 0.02, up: 0.03, tilt: 0.35 },
  seatLeft: { x: 0.34, z: 0.34, apart: 0.1, kneesOut: 0.04, up: 0.03, tilt: 0.35 },
};
