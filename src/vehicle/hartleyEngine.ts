import * as THREE from 'three';
import { bentTube, rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { boltHead, rib, turned } from './barPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import { facing } from './mowerPanels.ts';
import { markBattery, partMark } from './partMarks.ts';
import { HARTLEY_CASTING, HARTLEY_CLEANER, HARTLEY_EXHAUST, HARTLEY_STACK } from './hartleyBody.ts';
import type { HartleyMats } from './hartleyPanels.ts';

// The tractor's engine in the open under its bonnet (#2343), an upright three-cylinder diesel off photos of real ones: the injection pump with a pipe to each
// injector, the two fuel filters and the manifold up to its stack on the left; the dynamo on its belt, the starter and the air cleaner's canister on the right; the
// radiator, its fan and its hoses in front. Heights are off the ground.

/** Where each cylinder is, along z. */
const CYLINDERS = [0.660, 0.510, 0.360] as const;

/** A canister standing up, `r` round, from `foot` to `top`, with a rolled band at each of `bands`. */
const canister = (x: number, z: number, r: number, foot: number, top: number, bands: readonly number[] = [], n = 14): THREE.BufferGeometry => {
  const profile: [number, number][] = [[0.0001, 0], [r * 0.8, 0.001], [r, r * 0.22]];
  for (const b of bands) profile.push([r, b - foot - 0.006], [r * 1.08, b - foot - 0.004], [r * 1.08, b - foot + 0.004], [r, b - foot + 0.006]);
  profile.push([r, top - foot - r * 0.12], [r * 0.9, top - foot], [0.0001, top - foot]);
  return turned([x, foot, z], [x, top, z], profile, n);
};

/** The block, head and sump with everything bolted to them, and the marks the jobs by hand find them by. */
export function addHartleyEngine(root: THREE.Object3D, M: HartleyMats): void {
  const C = HARTLEY_CASTING;
  const [z0, z1] = C.engine;
  const w = C.half;
  // The block with its side covers, the head on it a little narrower and the rocker cover on that.
  put(merged([
    box(w * 2, 0.310, z1 - z0, 0, 0.640, (z0 + z1) / 2, 0.012), box(w * 1.72, 0.112, 0.560, 0, 0.8495, 0.500, 0.006), box(w * 1.84, 0.012, 0.572, 0, 0.7990, 0.500, 0.002), box(0.150, 0.058, 0.500, 0, 0.932, 0.500, 0.014),
    box(w * 2.06, 0.034, z1 - z0 - 0.01, 0, 0.490, (z0 + z1) / 2, 0.004),
    // (the sump, shallower at its front, with its flange over it)
    ...[1, -1].map((s) => facing([[0.180, 0.485], [0.180, C.sump + 0.006], [0.196, C.sump], [0.500, C.sump], [0.560, 0.418], [0.800, 0.434], [0.812, 0.485]], s > 0 ? 0 : -0.142, 0.142, 0.004)),
    turned([0, 0.932, 0.600], [0, 1.2, 0.600], [[0.024, 0.026], [0.024, 0.040], [0.0001, 0.041]], 10), // the oil's filler on top
    turned([0, 0.700, z1 - 0.004], [0, 0.700, 9], [[0.115, 0], [0.115, 0.022], [0.060, 0.030], [0.0001, 0.030]], 18), // the timing case
    ...[1, -1].map((s) => box(0.040, 0.075, 0.110, s * (w + 0.012), 0.548, 0.760, 0.006)), // its mounts
  ]), M.grey, root, 'engine');
  const bolts: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    for (let i = 0; i < 9; i++) bolts.push(boltHead([s * (w + 0.002), 0.490, 0.215 + i * 0.073], [s * (w + 0.0105), 0.490, 0.215 + i * 0.073], 0.0072)); // along the sump's flange
    for (const z of [0.745, 0.775]) bolts.push(boltHead([s * (w + 0.030), 0.560, z], [s * (w + 0.0410), 0.560, z], 0.0085));
  }
  for (const z of [0.300, 0.500, 0.700]) bolts.push(boltHead([0, 0.958, z], [0, 0.9700, z], 0.0085)); // down through the rocker cover
  for (const [y, z] of [[0.700, 0.300], [0.700, 0.470], [0.700, 0.640]]) bolts.push(turned([-w, y, z], [-9, y, z], [[0.0290, 0], [0.0290, 0.003], [0.022, 0.0065], [0.0001, 0.0070]], 12)); // the core plugs
  // What the bare block shows close to: a pressed cover down each side with its bolts, ribs up the casting between the cylinders, the head's nuts along its foot.
  for (const s of [1, -1]) {
    bolts.push(box(0.008, 0.112, 0.470, s * (w + 0.001), 0.590, 0.440, 0.003), box(0.006, 0.070, 0.420, s * (w + 0.0065), 0.590, 0.440, 0.003), rib(0.010, 0.012, 0.660, s * (w + 0.001), 0.664, 0.510), rib(0.012, 0.016, 0.660, s * (w + 0.001), 0.780, 0.510));
    for (let i = 0; i < 6; i++) for (const y of [0.543, 0.637]) bolts.push(boltHead([s * (w + 0.004), y, 0.222 + i * 0.087], [s * (w + 0.0105), y, 0.222 + i * 0.087], 0.0058));
    for (const z of [0.255, 0.385, 0.555, 0.725]) bolts.push(rib(0.010, 0.112, 0.012, s * (w + 0.001), 0.722, z));
    for (let i = 0; i < 7; i++) bolts.push(boltHead([s * (w * 0.94), 0.803, 0.250 + i * 0.083], [s * (w * 0.94), 0.8150, 0.250 + i * 0.083], 0.0085));
    for (const z of [0.330, 0.420, 0.590, 0.680]) bolts.push(rib(0.008, 0.070, 0.010, s * w * 0.86, 0.852, z));
  }
  put(merged(bolts), M.bolt, root);

  // On its left: the injection pump along the block behind its drive, a pipe up from it to the injector in the head over each cylinder and the spill pipe back along them.
  const px = w + 0.050;
  put(merged([
    turned([px, 0.690, 0.780], [px, 0.690, -9], [[0.0001, 0], [0.058, 0], [0.058, 0.022], [0.040, 0.030], [0.036, 0.060], [0.046, 0.066], [0.046, 0.140], [0.041, 0.150], [0.041, 0.160], [0.0001, 0.161]], 16), // the drive's flange and coupling
    box(0.078, 0.116, 0.128, px, 0.704, 0.638, 0.007), box(0.006, 0.060, 0.092, px + 0.0405, 0.692, 0.638, 0.002), box(0.086, 0.014, 0.136, px, 0.756, 0.638, 0.003), // its square body, with the cover on its side
    turned([px, 0.690, 0.576], [px, 0.690, -9], [[0.044, 0], [0.050, 0.004], [0.050, 0.030], [0.040, 0.046], [0.0001, 0.048]], 16), // and the governor behind it
    ...[0.665, 0.719].flatMap((y) => [0.600, 0.676].map((z) => boltHead([px + 0.043, y, z], [px + 0.0475, y, z], 0.0055))),
    box(0.060, 0.090, 0.024, w + 0.026, 0.690, 0.782, 0.004), ...[0, 1, 2].map((i) => turned([px + 0.006, 0.760, 0.638 + (1 - i) * 0.040], [px + 0.006, 9, 0.638 + (1 - i) * 0.040], [[0.0120, 0], [0.0120, 0.012], [0.0080, 0.014], [0.0080, 0.026], [0.0050, 0.030], [0.0001, 0.030]], 8)),
    turned([px - 0.010, 0.728, 0.745], [px - 0.004, 1.2, 0.760], [[0.017, 0], [0.017, 0.040], [0.027, 0.044], [0.027, 0.058], [0.0001, 0.060]], 14), // the engine oil's filler, up beside it
    ...CYLINDERS.flatMap((z) => [turned([w * 0.80, 0.872, z + 0.030], [w * 0.80 + 0.10, 1.30, z + 0.030], [[0.0155, 0], [0.0155, 0.020], [0.0095, 0.024], [0.0095, 0.052], [0.0001, 0.053]], 8)]),
  ]), M.grey, root);
  const pipes = CYLINDERS.map((z, i) => bentTube([[px + 0.006, 0.786, 0.638 + (1 - i) * 0.040], [px + 0.004, 0.816 + i * 0.006, 0.638 + (1 - i) * 0.040], [w - 0.010, 0.826 + i * 0.006, z + 0.040], [w - 0.012, 0.905, z + 0.036], [w * 0.80 + 0.010, 0.924, z + 0.030]], 0.0042, { bend: 0.018, steps: 2, radial: 6 }));
  put(merged(pipes), M.bolt, root);
  put(merged([bentTube([[w * 0.80 + 0.012, 0.922, 0.700], [w * 0.80 + 0.022, 0.914, 0.500], [w * 0.80 + 0.016, 0.912, 0.330], [px - 0.010, 0.880, 0.270]], 0.0028, { bend: 0.03, steps: 2, radial: 5 }), bentTube([[px + 0.020, 0.655, 0.600], [px + 0.016, 0.610, 0.560], [px + 0.006, 0.640, 0.330], [px - 0.002, 0.762, 0.300]], 0.0042, { bend: 0.04, steps: 2, radial: 5 })]), M.steel, root);
  // The two fuel filters under their one head, behind the stack.
  put(merged([box(0.062, 0.028, 0.170, px - 0.002, 0.8640, 0.268, 0.006), box(0.044, 0.070, 0.050, w + 0.010, 0.846, 0.268, 0.004), ...[0.226, 0.310].flatMap((z) => [canister(px, z, 0.0375, 0.736, 0.852, [0.835]), boltHead([px, 0.876, z], [px, 0.889, z], 0.0085)])]), M.galvanised, root);
  // The lift pump low on the block, its priming lever under it, and the plug the oil is drained at under the sump.
  put(merged([
    turned([w - 0.004, 0.655, 0.472], [9, 0.655, 0.472], [[0.030, 0], [0.030, 0.012], [0.022, 0.014], [0.022, 0.022], [0.031, 0.024], [0.031, 0.036], [0.018, 0.046], [0.0001, 0.050]], 9),
    rod([w + 0.012, 0.635, 0.472], [w + 0.040, 0.605, 0.466], 0.0045, 5), boltHead([0, C.sump + 0.006, 0.360], [0, C.sump - 0.012, 0.360], 0.0130),
  ]), M.grey, root);
  // The dipstick, in its tube.
  put(merged([rod([w + 0.003, 0.498, 0.410], [w + 0.022, 0.700, 0.420], 0.0052, 6), bentTube([[w + 0.022, 0.700, 0.420], [w + 0.023, 0.722, 0.421], [w + 0.040, 0.728, 0.421], [w + 0.038, 0.708, 0.421]], 0.0030, { bend: 0.008, steps: 2, radial: 5 })]), M.steel, root);

  // On its right: the dynamo in its cradle up at the front, the starter low at the back, the breather down the block's side and the air cleaner's canister.
  const dx = -(w + 0.056);
  const sx = -(w + 0.030); // the starter is tucked in over the radius rod
  put(merged([
    turned([dx, 0.795, 0.805], [dx, 0.795, -9], [[0.0001, 0], [0.046, 0.002], [0.052, 0.010], [0.052, 0.022], [0.049, 0.024], [0.049, 0.150], [0.052, 0.152], [0.052, 0.170], [0.040, 0.180], [0.0001, 0.182]], 18),
    turned([sx, 0.622, 0.415], [sx, 0.622, -9], [[0.0001, 0], [0.036, 0.002], [0.050, 0.012], [0.050, 0.190], [0.054, 0.194], [0.054, 0.218], [0.0001, 0.219]], 18),
    turned([sx - 0.004, 0.692, 0.395], [sx - 0.004, 0.692, -9], [[0.0001, 0], [0.018, 0.001], [0.0235, 0.008], [0.0235, 0.110], [0.0001, 0.111]], 12), // its solenoid
  ]), M.dark, root);
  put(merged([box(0.060, 0.018, 0.150, -(w + 0.030), 0.738, 0.720, 0.004), facing([[0.805, 0.832], [0.805, 0.848], [0.795, 0.856], [0.785, 0.848], [0.782, 0.826]], -(w + 0.075), 0.055, 0.002), box(0.030, 0.150, 0.026, -(w + 0.015), 0.590, 0.196, 0.004)]), M.grey, root);
  put(merged([bentTube([[-(w - 0.03), 0.900, 0.560], [-(w + 0.022), 0.900, 0.560], [-(w + 0.026), 0.640, 0.545], [-(w + 0.020), 0.470, 0.530]], 0.0115, { bend: 0.03, steps: 3, radial: 7 })]), M.grey, root);
  const K = HARTLEY_CLEANER;
  put(merged([canister(K.x, K.z, K.r, K.foot, K.top, [K.top - 0.040, K.foot + 0.070], 18), box(0.060, 0.026, 0.050, K.x + 0.070, 0.905, K.z, 0.004), bentTube([[K.x, K.top - 0.020, K.z], [K.x + 0.020, K.top + 0.030, K.z + 0.040], [K.x + 0.030, K.top + 0.020, 0.235], [-w * 0.80, 0.890, 0.330], [-w * 0.80, 0.888, 0.400]], 0.0290, { bend: 0.05, steps: 3, radial: 10 })]), M.grey, root);
  put(merged([rod([-w * 0.80, 0.888, 0.300], [-w * 0.80, 0.888, 0.700], 0.0310, 10), ...[-0.048, 0.048].map((dz) => rod([K.x - K.r - 0.004, K.foot + 0.055, K.z + dz * 0.3], [K.x - K.r - 0.004, K.foot + 0.090, K.z + dz * 0.3], 0.004, 6))]), M.grey, root); // the inlet manifold along the head
  const wires = [bentTube([[sx - 0.004, 0.692, 0.390], [sx - 0.004, 0.702, 0.432], [-(w + 0.012), 0.800, 0.440], [-(w + 0.012), 0.945, 0.400], [-0.050, 0.990, 0.300], [0.030, 0.990, 0.240]], 0.0055, { bend: 0.03, steps: 2, radial: 5 }), bentTube([[dx - 0.010, 0.836, 0.640], [dx - 0.004, 0.866, 0.560], [-0.190, 0.930, 0.420], [-0.060, 0.978, 0.310], [0.030, 0.978, 0.240]], 0.0036, { bend: 0.03, steps: 2, radial: 5 })];

  // The front end: the fan on its hub, its belt round the crank's pulley and the dynamo's, the radiator in its shroud, and the hoses top and bottom.
  put(merged([
    turned([0, 0.560, z1 + 0.020], [0, 0.560, 9], [[0.066, 0], [0.074, 0.003], [0.062, 0.011], [0.074, 0.019], [0.066, 0.022], [0.024, 0.023], [0.024, 0.030], [0.0001, 0.030]], 18),
    turned([0, 0.800, z1 - 0.030], [0, 0.800, 9], [[0.036, 0], [0.036, 0.048], [0.058, 0.050], [0.050, 0.060], [0.058, 0.070], [0.046, 0.072], [0.046, 0.108], [0.022, 0.110], [0.0001, 0.111]], 16),
    turned([dx, 0.795, z1 + 0.018], [dx, 0.795, 9], [[0.040, 0], [0.034, 0.010], [0.040, 0.020], [0.0001, 0.021]], 14), rod([dx, 0.795, 0.800], [dx, 0.795, z1 + 0.030], 0.011, 8),
    ...[0, 1, 2, 3].map((i) => box(0.054, 0.136, 0.0030, 0, 0.106, 0, 0.0008).rotateY(0.42).rotateZ((i * Math.PI) / 2 + 0.35).translate(0, 0.800, z1 + 0.066)),
  ]), M.grey, root);
  const belt: Vec3[] = [[0.066, 0.560, 0], [0.050, 0.802, 0], [0, 0.854, 0], [dx * 0.98, 0.833, 0], [dx - 0.036, 0.795, 0], [dx + 0.010, 0.757, 0], [-0.045, 0.505, 0], [0.012, 0.494, 0]].map(([x, y]): Vec3 => [x, y, z1 + 0.030]);
  put(merged([bentTube(belt, 0.0062, { bend: 0.035, steps: 3, closed: true, radial: 5 }), ...wires,
    bentTube([[0.120, 0.548, 0.955], [0.122, 0.550, 0.905], [0.150, 0.585, 0.878], [0.152, 0.775, 0.874], [0.100, 0.803, 0.842], [0.030, 0.800, 0.838]], 0.0205, { bend: 0.045, steps: 4, radial: 10 }), // the bottom hose, up across the front of the engine
    bentTube([[0, 0.900, 0.745], [0, 0.985, 0.790], [0.020, 1.020, 0.880], [0.020, 1.045, 0.945]], 0.0215, { bend: 0.05, steps: 3, radial: 10 }), // and the top one
  ]), M.rubber, root);
  const clips: [Vec3, Vec3][] = [[[0.1212, 0.549, 0.934], [0.1217, 0.5495, 0.922]], [[0.080, 0.802, 0.840], [0.068, 0.8016, 0.8395]], [[0.020, 1.036, 0.920], [0.020, 1.041, 0.932]], [[0, 0.932, 0.759], [0, 0.944, 0.765]]];
  put(merged([turned([0, 0.870, 0.745], [0, 9, 0.745], [[0.034, 0], [0.034, 0.030], [0.027, 0.036], [0.027, 0.062], [0.0001, 0.062]], 12), ...clips.map(([a, b]) => rod(a, b, 0.0245, 12))]), M.galvanised, root); // the thermostat's housing and the hoses' clips
  put(merged([
    box(0.350, 0.520, 0.006, 0, 0.795, 0.952, 0.001), // its core, black behind the grille and through the fan
  ]), M.hole, root);
  put(merged([box(0.386, 0.052, 0.070, 0, 1.070, 0.975, 0.008), box(0.362, 0.046, 0.070, 0, 0.545, 0.975, 0.008), ...[1, -1].map((s) => box(0.012, 0.500, 0.074, s * 0.175, 0.806, 0.972, 0.002)), ...[1, -1].map((s) => facing([[0.948, 1.050], [0.948, 0.560], [0.905, 0.590], [0.888, 0.700], [0.888, 0.900], [0.905, 1.020]], s > 0 ? 0.180 : -0.183, 0.003, 0.0008))]), M.grey, root, 'radiator');
  // Its cap, up through the lid's front end.
  put(turned([0, 1.090, 0.985], [0, 9, 0.985], [[0.026, 0], [0.026, 0.074], [0.034, 0.075], [0.036, 0.080], [0.036, 0.090], [0.022, 0.097], [0.0001, 0.098]], 14), M.brass, root, 'radiatorCap');

  // What the jobs by hand look for (#1461 to #1465, #1468): each where that part is drawn.
  partMark(root, 'oilFiller', 0, 0.972, 0.600);
  partMark(root, 'thermostatHousing', 0, 0.920, 0.745);
  partMark(root, 'hoseClip', 0.020, 1.038, 0.926);
  partMark(root, 'rockerCover', 0, 0.965, 0.500);
  partMark(root, 'valveAdjusters', 0.055, 0.955, 0.640);
  partMark(root, 'crankNut', 0, 0.560, z1 + 0.050);
  partMark(root, 'sump', 0, C.sump, 0.360);
  partMark(root, 'drainPlug', 0, C.sump - 0.012, 0.360);
  partMark(root, 'dipstick', w + 0.040, 0.728, 0.421);
  partMark(root, 'fuelFilter', px + 0.0375, 0.790, 0.310);
  partMark(root, 'bleedScrew', px, 0.892, 0.310);
  partMark(root, 'liftPump', w + 0.046, 0.655, 0.472);
  partMark(root, 'engineMounts', w + 0.040, 0.560, 0.760);
  partMark(root, 'airFilter', K.x, K.foot + 0.060, K.z);
  // The battery on its tray under the back of the bonnet, behind the engine.
  const bx = 0.105;
  put(merged([box(0.170, 0.140, 0.150, bx - 0.010, 1.022, 0.215, 0.006), ...[0.045, -0.045].map((d) => turned([bx + 0.040, 1.090, 0.215 + d], [bx + 0.040, 9, 0.215 + d], [[0.0095, 0], [0.0085, 0.014], [0.0001, 0.0145]], 8))]), M.black, root);
  put(merged([box(0.200, 0.008, 0.180, bx - 0.010, 0.948, 0.215, 0.002), box(0.186, 0.010, 0.020, bx - 0.010, 1.094, 0.215, 0.002), rod([bx - 0.099, 0.945, 0.215], [bx - 0.099, 1.104, 0.215], 0.004, 6), rod([bx + 0.081, 0.945, 0.215], [bx + 0.081, 1.104, 0.215], 0.004, 6)]), M.dark, root);
  markBattery(root, { battery: [bx - 0.010, 1.092, 0.215], red: [bx + 0.040, 1.100, 0.260], black: [bx + 0.040, 1.100, 0.170], holdDown: [bx + 0.081, 1.100, 0.215] });
}

/** The red stack of the air cleaner up through the bonnet: short and fat, in a collar, with a deep round cap. */
export function addHartleyStack(root: THREE.Object3D, M: HartleyMats): void {
  const S = HARTLEY_STACK;
  const h = S.top - S.base;
  const tube = put(new THREE.CylinderGeometry(0.0300, 0.0320, h, 16), M.paint, root, 'airCleaner');
  tube.position.set(S.x, S.base + h / 2, S.z);
  const cap = put(new THREE.CylinderGeometry(0.0480, 0.0520, 0.034, 16), M.paint, root, 'airCleanerCap');
  cap.position.set(S.x, S.top + 0.006, S.z);
  put(merged([turned([S.x, S.top + 0.022, S.z], [S.x, 9, S.z], [[0.0480, 0], [0.040, 0.008], [0.020, 0.013], [0.0001, 0.014]], 16), turned([S.x, S.top - 0.052, S.z], [S.x, 9, S.z], [[0.0310, 0], [0.0390, 0.004], [0.0520, 0.036], [0.0520, 0.042]], 16)]), M.paint, root);
  put(turned([S.x, 1.1625, S.z], [S.x - 0.33, 2.1625, S.z], [[0.0440, 0], [0.0440, 0.0060], [0.0390, 0.0110], [0.0300, 0.0130]], 18), M.rubber, root); // the rubber it stands in, square to the bonnet there
}

/** The exhaust: the rusty manifold along the head to an elbow at its back, the galvanised sleeve of the silencer and the plain pipe up out of it, with its flap. */
export function addHartleyExhaust(root: THREE.Object3D, M: HartleyMats): void {
  const E = HARTLEY_EXHAUST;
  const w = HARTLEY_CASTING.half * 0.86;
  put(merged([
    ...CYLINDERS.map((z) => box(0.062, 0.046, 0.058, w + 0.018, 0.852, z - 0.020, 0.006)),
    bentTube([[w + 0.050, 0.862, 0.690], [w + 0.056, 0.866, 0.560], [w + 0.052, 0.862, 0.310]], (t) => 0.0290 - 0.007 * Math.abs(t - 0.45), { bend: 0.05, steps: 3, radial: 10 }),
    ...[0.690, 0.310].map((z) => turned([w + (z > 0.5 ? 0.050 : 0.052), 0.862, z], [w + 0.05, 0.862, z > 0.5 ? 9 : -9], [[0.0240, -0.004], [0.0180, 0.008], [0.0001, 0.012]], 10)),
    bentTube([[w + 0.054, 0.866, E.z], [E.x - 0.012, 0.866, E.z], [E.x, 0.882, E.z], [E.x, E.sleeve[0] + 0.004, E.z]], 0.0290, { bend: 0.035, steps: 4, radial: 12 }),
    turned([E.x, E.elbow, E.z], [E.x, 9, E.z], [[0.0290, 0], [0.0390, 0.002], [0.0390, 0.012], [0.0290, 0.014]], 12), // the clamp's ring
  ]), M.rust, root);
  const long = E.sleeve[1] - E.sleeve[0];
  put(turned([E.x, E.sleeve[0], E.z], [E.x, 9, E.z], [[0.0275, 0], [E.sleeveR * 0.96, 0.002], [E.sleeveR * 1.05, 0.006], [E.sleeveR, 0.012], [E.sleeveR, long - 0.010], [E.sleeveR * 0.9, long], [E.pipeR, long + 0.003]], 18), M.galvanised, root, 'silencer');
  put(turned([E.x, E.sleeve[1] - 0.010, E.z], [E.x, 9, E.z], [[E.pipeR, 0], [E.pipeR, E.top - E.sleeve[1] + 0.004], [E.pipeR - 0.0025, E.top - E.sleeve[1] + 0.004], [E.pipeR - 0.0025, E.top - E.sleeve[1] - 0.04], [0.0001, E.top - E.sleeve[1] - 0.04]], 14), M.rust, root);
  partMark(root, 'exhaustJoint', E.x, E.elbow + 0.006, E.z); // the exhaust jobs by hand (#1463): where the stack slides over the manifold's elbow
  const flap = new THREE.Group();
  flap.name = 'exhaustFlap';
  flap.userData.keep = true;
  flap.position.set(E.x, E.top + 0.004, E.z - 0.036); // hinged at the back
  put(merged([turned([0, 0, 0.036], [0, 9, 0.036], [[0.0001, -0.002], [0.0320, -0.002], [0.0320, 0.001], [0.018, 0.004], [0.0001, 0.005]], 14), rod([-0.020, 0, 0], [0.020, 0, 0], 0.0042, 6), box(0.016, 0.022, 0.010, 0, -0.008, 0.0045, 0.001), rib(0.010, 0.0030, 0.055, 0, -0.0015, -0.027), rod([0, -0.006, -0.056], [0, 0.007, -0.056], 0.011, 8)]), M.dark, flap);
  root.add(flap);
  const tip = new THREE.Object3D();
  tip.name = 'exhaustTip';
  tip.position.set(E.x, E.top + 0.050, E.z);
  tip.rotation.x = Math.PI / 2; // smoke leaves along its -Z, which now points up
  root.add(tip);
}
