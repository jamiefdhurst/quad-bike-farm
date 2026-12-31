// After a Massey Ferguson 35.
// The tractor's numbers (#2343): the three-cylinder diesel of about 1960, the Hartley 35. Its tinwork, controls, castings and linkage are measured off photos of
// one of 1959 (the cameras worked out from what several show, its published 1,830 mm wheelbase the rule), its engine, exhaust and full-sized back wheels off
// photos of others. Heights are off the ground as it stands in play, its body down on its springs by HARTLEY_STOOD, and tractorModel.ts lifts all of it by that;
// what the game has fixed (MF_STEERING, the seat's anchor, the linkage's ends) is in the body's own frame and says so. +z is forward, +x the driver's left.
//
// The game's steering wheel is 13 cm lower and 8 cm further forward against the body than the real one, and stays: so the back of the bonnet and the cowl are
// drawn that much further forward (`aft`), or the wheel would turn inside them.
import type { Vec3 } from './detail/moulded.ts';

/** How far the body goes down on its springs in play (tests/hartleyRider.test.js holds it to the physics). */
export const HARTLEY_STOOD = 0.0945;

/** The wheels: a big lugged 11.2-28 behind and a narrow ribbed 5.50-16 in front, where the handling has them. */
export const MF_WHEELS = {
  rearR: 0.585, frontR: 0.355, rearX: 0.62, frontX: 0.58, frontZ: 0.915, rearZ: -0.915,
  rearW: 0.3, frontW: 0.14, rearRim: 0.356, frontRim: 0.2,
};

type Line = readonly (readonly [number, number])[];
/** Where a line of [at, value], its first numbers going up, is at `x`. */
export function lineAt(line: Line, x: number): number {
  const i = Math.min(line.length - 1, Math.max(1, line.findIndex((p) => p[0] >= x) === -1 ? line.length - 1 : line.findIndex((p) => p[0] >= x)));
  const [a, b] = [line[i - 1], line[i]];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
}

/** Where something the photos have at `z` behind the bonnet's middle is drawn: the back of the bonnet comes 11 cm forward and the cowl's end 14, clear of the steering wheel. */
export const aft = (z: number): number => (z < 0.8 ? z + 0.145 * ((0.8 - z) / 0.99) : z);

/** The bonnet, by z: its crown (the lid stands 9 mm over it), half its width at the crease, the crease's height, how far the band under it stands out, and its lower edge. */
export const HARTLEY_BONNET = {
  from: aft(0.004), to: 0.905,
  crown: [[0.10, 1.171], [0.5, 1.1725], [0.8, 1.1685], [0.905, 1.1635]] as Line,
  half: [[0.10, 0.2480], [0.5, 0.2480], [0.8, 0.2420], [0.905, 0.2340]] as Line,
  crease: [[0.255, 0.9860], [0.285, 0.9870], [0.318, 1.0150], [0.72, 1.0060], [0.788, 1.0000], [0.824, 0.9800], [0.862, 0.9800], [0.905, 0.9990]] as Line,
  out: [[0.270, 0], [0.318, 0.0120], [0.770, 0.0120], [0.835, 0]] as Line,
  low: [[0.10, 0.9835], [0.29, 0.9800], [0.62, 0.9690], [0.740, 0.9640], [0.785, 0.9570], [0.822, 0.9420], [0.862, 0.9765], [0.905, 0.9965]] as Line,
};
/** The bonnet's round shoulder, from its crown to its crease: [how far out, how far down], of the whole way. */
export const HARTLEY_SHOULDER: Line = [[0, 0], [0.27, 0.004], [0.46, 0.036], [0.64, 0.135], [0.78, 0.290], [0.89, 0.520], [0.955, 0.750], [0.988, 0.930], [1, 1]];
/** The lid along its crown, its two catches and the rubber across its back end. */
export const HARTLEY_LID = { from: aft(0.052), to: 1.018, half: [0.068, 0.076], high: 0.009, catches: [aft(0.18), 0.93] };

/** The nose, by height: its front on the middle line, half its width where the bonnet's front edge is (z 0.905), and where its side stops at the arch over the engine. */
export const HARTLEY_NOSE = {
  front: [[0.545, 1.098], [0.60, 1.112], [0.68, 1.121], [0.79, 1.127], [0.90, 1.132], [0.96, 1.136], [1.012, 1.138], [1.055, 1.133], [1.094, 1.119], [1.128, 1.093], [1.148, 1.060], [1.158, 1.018], [1.1635, 0.940]] as Line,
  half: [[0.545, 0.196], [0.65, 0.206], [0.80, 0.221], [0.95, 0.233], [0.999, 0.234]] as Line,
  back: [[0.545, 0.992], [0.60, 0.976], [0.70, 0.977], [0.745, 0.976], [0.815, 0.960], [0.874, 0.922], [0.915, 0.861], [0.9405, 0.823], [0.9750, 0.862], [0.9940, 0.905]] as Line,
  seam: 0.994, foot: 0.545,
};
/** Its plan at any height, from the middle of its front round to its side: [how far out, how far forward of the bonnet's edge], of the whole way. */
export const HARTLEY_PLAN: Line = [[0, 1], [0.40, 0.992], [0.62, 0.965], [0.78, 0.905], [0.89, 0.790], [0.955, 0.610], [0.99, 0.330], [1, 0]];
/** The grille: one grey pressed plate with two banks of slots across, either side of a plain strip, let into the nose. */
export const HARTLEY_GRILLE = { top: 1.037, foot: 0.645, halfTop: 0.158, halfFoot: 0.138, drop: 0.016, slots: 17, strip: 0.021, frame: 0.017 };
/** The round headlamps in their red cups, each on a stalk from a plate bolted to the nose's side; the lens' middle. */
export const HARTLEY_LAMP = { x: 0.300, y: 0.925, z: 1.108, r: 0.0720, deep: 0.075, plate: [0.226, 0.880, 1.008] as Vec3 };

/** The cowl round the tank, behind the rubber on the bonnet's edge: half its width, its top and its foot, by z, and how far its back leans in at the foot. */
export const HARTLEY_COWL = {
  z: [0.107, 0.078, 0.035, -0.006, -0.032, -0.044, -0.050],
  half: [0.2475, 0.2465, 0.2400, 0.2270, 0.2120, 0.1980, 0.1840],
  top: [1.1700, 1.1620, 1.1430, 1.1245, 1.1115, 1.1030, 1.0920],
  foot: [0.9825, 0.9780, 0.9680, 0.9600, 0.9560, 0.9570, 0.9610],
  lean: 0.17,
};
/** Its squarer shoulder, flat enough on top for the instruments: [out, down], of the whole way. */
export const HARTLEY_COWL_SHOULDER: Line = [[0, 0], [0.34, 0], [0.60, 0.004], [0.74, 0.030], [0.85, 0.105], [0.93, 0.230], [0.98, 0.420], [1, 0.640], [1, 1]];
/** Where the instruments' plate lies on it: its middle and how it is tilted, off the ground. */
export const HARTLEY_FACE = { at: [0, 1.1415, 0.0285] as Vec3, tilt: Math.PI / 2 - Math.atan(0.452), scale: 1.4 };
/** The dash group's fixed place in the body's own frame (tests/fixedPoints.json), its tilt and its scale: what is drawn in it is set back onto the cowl. */
export const HARTLEY_DASH_AT = { at: [0, 1.08216, 0.21855] as Vec3, tilt: 1.2, scale: 1.5 };

/** The steering wheel's centre (a fixed point), the column's rake and the wheel's radius, in the body's own frame. */
export const MF_STEERING = { column: [0, 1.08, -0.02], rake: 0.75, length: 0.164, r: 0.22 };

/** The seat: the pan's middle and top, its cushion and the pad behind you. */
export const HARTLEY_SEAT = { z: -0.785, pan: 0.996, top: 1.047, half: [0.128, 0.214], deep: 0.365, pad: { y: 1.180, z: -1.012, w: 0.405, h: 0.150, lean: 0.30 } };

/** The mudguards, in the body's own frame about the back wheels' middles: their radius, how far round they go, their edges and how far down their inner sides come. */
export const MF_GUARD = {
  r: 0.585 + 0.18, // (the wheel rises 9 cm into it on its springs, then bounces: 18 cm clear of the tread to start with)
  from: 0.13, to: 2.42, out: 0.805, in: 0.436, deep: 0.40,
};

/** The footplates, the pedals (each its shaft's x, y and z) and the levers, off the ground. */
export const HARTLEY_FOOT = { y: 0.508, x0: 0.215, x1: 0.520, z0: -0.420, z1: -0.085, lip: 0.105 };
export const HARTLEY_PEDALS = { clutch: [0.262, 0.545, -0.090] as Vec3, brakes: [[-0.262, 0.545, -0.090], [-0.372, 0.545, -0.090]] as Vec3[], accel: [-0.205, 0.560, -0.130] as Vec3 };
export const HARTLEY_LEVERS = { gear: [-0.030, 0.846, -0.375] as Vec3, range: [0.060, 0.846, -0.405] as Vec3, park: [-0.165, 0.850, -0.545] as Vec3, lift: [0.182, 0.872, -0.560] as Vec3 };

/** The castings by z: the engine, the clutch's housing to its flange, the gearbox and the middle with the axle in it. */
export const HARTLEY_CASTING = { engine: [0.170, 0.850], flange: -0.268, gearbox: -0.640, back: -1.140, half: 0.168, sump: 0.390, top: 0.745 };

/** The upright exhaust up the left of the bonnet, off the ground: the manifold's elbow, the galvanised sleeve of its silencer, and its top. */
export const HARTLEY_EXHAUST = { x: 0.297, z: 0.560, elbow: 0.905, sleeve: [0.955, 1.375], sleeveR: 0.0385, pipeR: 0.0265, top: 1.915 };
/** The air cleaner's red stack through the bonnet on the right. */
export const HARTLEY_STACK = { x: -0.128, z: 0.430, base: 1.105, top: 1.268 };
/** Its canister, down the engine's right side. */
export const HARTLEY_CLEANER = { x: -0.215, z: 0.125, top: 0.972, foot: 0.766, r: 0.066 };

/** The front axle's beam, its kingpins, and the rods either side: the flat radius rods and the drag links over them, off the ground. */
export const HARTLEY_AXLE = { y: 0.470, half: 0.455, kingpin: 0.468, z: 0.915, deep: 0.074 };
export const HARTLEY_RODS = {
  radius: [[0.400, 0.478, 0.885], [0.330, 0.500, 0.560], [0.214, 0.528, -0.060]] as Vec3[],
  drag: [[0.4060, 0.640, 0.800], [0.330, 0.628, 0.500], [0.262, 0.584, -0.070]] as Vec3[],
  arm: [[0.232, 0.775, -0.030], [0.262, 0.700, -0.040], [0.262, 0.584, -0.075]] as Vec3[],
};
/** The red toolbox on the left radius rod: its middle and size. */
export const HARTLEY_TOOLBOX = { at: [0.372, 0.600, 0.417] as Vec3, size: [0.095, 0.112, 0.268] as Vec3 };

// What the older tests and the things that stand on the tractor read, in the body's own frame ------------------------------------

/** The bonnet's stations (z, width, bottom, top). */
export const MF_BONNET = [HARTLEY_BONNET.from, 0.5, 0.8, 0.905].map((z) => ({ z, w: lineAt(HARTLEY_BONNET.half, z) * 2, y0: lineAt(HARTLEY_BONNET.low, z) + HARTLEY_STOOD, y1: lineAt(HARTLEY_BONNET.crown, z) + HARTLEY_STOOD }));
/** The instruments' plane, as a point on it and its tilt. */
export const MF_PANEL = { tilt: HARTLEY_FACE.tilt, at: [HARTLEY_FACE.at[0], HARTLEY_FACE.at[1] + HARTLEY_STOOD, HARTLEY_FACE.at[2]] };
export const panelY = (z: number): number => MF_PANEL.at[1] + Math.tan(Math.PI / 2 - MF_PANEL.tilt) * (z - MF_PANEL.at[2]);
/** The cowl's stations. */
export const MF_COWL = HARTLEY_COWL.z.map((z, i) => ({ z, w: HARTLEY_COWL.half[i] * 2, y0: HARTLEY_COWL.foot[i] + HARTLEY_STOOD, y1: HARTLEY_COWL.top[i] + HARTLEY_STOOD }));
