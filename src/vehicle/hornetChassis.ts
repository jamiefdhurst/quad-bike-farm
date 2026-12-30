import * as THREE from 'three';
import { bentTube, lathe, loftGeometry, rod } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import type { KitFit } from './kitFit.ts';
import { box, cast, disc, flipX, kickFoot, merged, pair, put, strip, weldedTube } from './quadPieces.ts';
import { bevelBox, type Vec3 } from './detail/moulded.ts';
import { bothFaces, bothSides, fairNet, netSkin, otherSide, type Net } from './detail/plastics.ts';
import { expansionChamber, finStack, piercedSheet, roundHole, slotHole, toothedPeg } from './detail/sports.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import { boltsMesh } from '../world/kits/fixings.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { partMark } from './partMarks.ts';

// What shows under and between the Hornet's plastics (#2334): the silver tube frame, the black two-stroke with its carb and its fat exhaust, the
// arms, the feet, the bumper, the grab bar, the lamp and the oil tank at the back, all off the same photos and in the same frame as hornetDeck.ts.
// The pegs, grips, seats and eyes are fixed points and are not moved here. Tubes are in the frame's material, which the model turns silver.

const TUBE = 0.0165;
/** Bolts nobody looks for by name, so they join the rest of their metal. */
export function bolts(...args: Parameters<typeof boltsMesh>): THREE.Mesh {
  const mesh = boltsMesh(...args);
  mesh.geometry = strip(mesh.geometry);
  mesh.name = '';
  return mesh;
}

// Frame ------------------------------------------------------------------------

/** The left cradle, one tube bent all the way round: down beside the nose, over the engine under the tank's edge, down behind it, and forward along the bottom. */
const CRADLE: readonly Vec3[] = [
  [0.090, 0.703, 0.645], [0.108, 0.744, 0.565], [0.140, 0.806, 0.455], [0.162, 0.846, 0.355], [0.170, 0.848, 0.268], [0.168, 0.820, 0.195], [0.172, 0.766, 0.060], [0.171, 0.737, -0.006], [0.165, 0.703, -0.068],
  [0.152, 0.660, -0.118], [0.144, 0.610, -0.151], [0.139, 0.545, -0.163], [0.137, 0.375, -0.137], [0.132, 0.290, -0.112], [0.126, 0.262, -0.060], [0.120, 0.262, 0.450], [0.090, 0.262, 0.680], [0.080, 0.292, 0.722], [0.079, 0.490, 0.716],
];
/** The tube round the back, up from the pivot under the mudguard to the tail, across and down the other side: its left half. */
const TAIL_TUBE: readonly Vec3[] = [[0.138, 0.415, -0.142], [0.120, 0.660, -0.500], [0.102, 0.735, -0.700], [0.100, 0.738, -0.790]];
/** Where the swingarm turns, in the frame's plates. */
export const HORNET_PIVOT: readonly [number, number, number] = [0, 0.375, -0.130];
/** Where the front arms' inner ends are: how far out, how high each is, how far apart its legs' ends are either side of the wheel, and where along the machine that is. */
export const HORNET_ARMS = { inner: 0.092, lower: 0.24, upper: 0.38, spreadLower: 0.118, spreadUpper: 0.100, z: 0.62 } as const;

/** The frame: both cradles, the tubes that brace them across and from the front down to under the engine, the back's, and the plates things bolt to. */
export function addHornetFrame(root: THREE.Object3D, MAT: MatSet): void {
  const cradle = bentTube(CRADLE, TUBE, { bend: 0.03, steps: 2, radial: 8, closed: true });
  const left: THREE.BufferGeometry[] = [
    cradle,
    weldedTube([[0.110, 0.748, 0.558], [0.123, 0.262, 0.160]], TUBE, [0.022, 0.024], { radial: 8 }), // down from the front to under the engine
    weldedTube([[0.1145, 0.550, 0.396], [0.0815, 0.545, 0.701]], 0.0135, 0.019),
    weldedTube([[0.100, 0.550, 0.522], [0.1095, 0.262, 0.522]], 0.0115, [0.013, 0.017]), // the back of the arms' mounts
    // The flat bar with holes along it under the seat's side.
    box(0.012, 0.022, 0.330, 0.129, 0.5335, -0.318, 0.002),
    // The plates: round the pivot, at the shock's top and where the pegs are bolted.
    cast([[-0.180, 0.405], [-0.150, 0.440], [-0.105, 0.420], [-0.080, 0.375], [-0.075, 0.300], [-0.100, 0.262], [-0.135, 0.270], [-0.165, 0.330]], 1, 0.128, 0.004),
    box(0.012, 0.060, 0.060, 0.108, 0.692, 0.560, 0.002),
    box(0.020, 0.034, 0.030, 0.093, HORNET_ARMS.upper, 0.722, 0.002),
    box(0.022, 0.034, 0.030, 0.099, HORNET_ARMS.upper, 0.521, 0.002),
    box(0.026, 0.040, 0.030, 0.092, HORNET_ARMS.lower + 0.006, 0.738, 0.002),
    box(0.026, 0.040, 0.030, 0.099, HORNET_ARMS.lower + 0.006, 0.502, 0.002),
  ];
  const across = (y: number, z: number, x: number, r = 0.0125) => weldedTube([[-x, y, z], [x, y, z]], r, TUBE);
  put(merged([
    ...left.flatMap((g) => [g, otherSide(g)]),
    across(0.735, 0.585, 0.104), across(0.545, 0.701, 0.0815), across(0.262, 0.450, 0.120), across(0.262, 0.675, 0.091), across(0.262, 0.020, 0.126), across(0.290, -0.112, 0.132, 0.014),
    bentTube([...TAIL_TUBE, ...flipX(TAIL_TUBE).reverse()], 0.0150, { bend: 0.04, steps: 3, radial: 8 }), across(0.640, -0.470, 0.122), across(0.665, -0.112, 0.153),
    rod([-0.137, HORNET_PIVOT[1], HORNET_PIVOT[2]], [0.137, HORNET_PIVOT[1], HORNET_PIVOT[2]], 0.012, 8),
    // The pierced plate between the front tubes, over the arms.
    piercedSheet([[-0.080, 0.028], [-0.050, 0.004], [0.050, 0.004], [0.080, 0.028], [0.080, 0.062], [0.050, 0.040], [-0.050, 0.040], [-0.080, 0.062]], [roundHole(-0.044, 0.021, 0.008), roundHole(0.044, 0.021, 0.008)], 0.004).rotateX(-0.25).translate(0, 0.590, 0.712),
  ]), MAT.frame, root, 'frameTubes');
  // The holes in the flat bars, dark, and the black bands that hold the wires to the tubes.
  const holes = [0, 1, 2, 3, 4, 5].map((i) => new THREE.CircleGeometry(0.0055, 10).rotateY(Math.PI / 2).translate(0.1356, 0.5335, -0.200 - i * 0.045));
  put(merged(holes.flatMap((g) => [g, otherSide(g)])), MAT.hole, root);
  const band = (a: Vec3, b: Vec3) => rod(a, b, TUBE + 0.002, 10);
  const bands: THREE.BufferGeometry[] = [band([0.1487, 0.638, -0.1345], [0.1460, 0.624, -0.1440]), band([0.1695, 0.7935, 0.130], [0.1705, 0.7855, 0.110])];
  // The rubber bushes the arms turn in: they lie along the arms' own hinge, so they stay with the frame.
  const A = HORNET_ARMS;
  for (const [y, d] of [[A.lower, A.spreadLower], [A.upper, A.spreadUpper]]) for (const f of [1, -1]) bands.push(new THREE.CylinderGeometry(0.0175, 0.0175, 0.040, 10).rotateX(Math.PI / 2).translate(A.inner, y, A.z + f * d));
  put(merged(bands.flatMap((g) => [g, otherSide(g)])), MAT.rubber, root);
  const heads: Vec3[] = [[0.1525, HORNET_PIVOT[1], HORNET_PIVOT[2]], [0.1155, 0.700, 0.573]];
  root.add(bolts([...heads, ...flipX(heads), [0, 0.622, 0.712]], [[1, 0, 0], [1, 0, 0], [-1, 0, 0], [-1, 0, 0], [0, 0.2, 1]], MAT.chrome, { size: 0.020, kind: 'hex' }));
  // The steering column, up through the nose behind the lamp, with a rubber gaiter where it comes through.
  put(rod([0, 0.300, 0.655], [0, 0.955, 0.4385], 0.0165, 10), MAT.steel, root);
  const gaiter = lathe([[0.032, -0.022], [0.031, -0.004], [0.026, 0.004], [0.029, 0.010], [0.023, 0.017], [0.026, 0.023], [0.0175, 0.032]], 18);
  put(gaiter.rotateX(-0.32).translate(0, 0.917, 0.4505), MAT.rubber, root);
}

/** One front arm, about its inner end: an A of tube out to the ball joint at `long`, the lower with the shock's foot and the track rod by it. */
export function hornetArm(s: number, long: number, lower: boolean): { tubes: THREE.BufferGeometry; steel: THREE.BufferGeometry | null } {
  const spread = lower ? HORNET_ARMS.spreadLower : HORNET_ARMS.spreadUpper;
  const at = (x: number, y: number, z: number): Vec3 => [s * x, y, z];
  const leg = (d: number) => bentTube([at(0, 0, d * spread), at(long * 0.55, 0, d * spread * 0.62), at(long, 0, 0)], 0.0125, { bend: 0.06, steps: 3, radial: 8 });
  const tubes = [leg(1), leg(-1)];
  if (lower) tubes.push(bevelBox(0.040, 0.006, 0.110, 0.001).translate(s * long * 0.52, 0.008, 0), ...[-0.016, 0.016].map((z) => bevelBox(0.034, 0.034, 0.005, 0.001).translate(s * long * 0.52, 0.020, z)));
  else tubes.push(rod(at(long * 0.62, 0, 0.058), at(long * 0.62, 0, -0.058), 0.009, 6));
  tubes.push(bevelBox(0.050, 0.010, 0.040, 0.003).translate(s * (long - 0.018), 0, 0));
  const ball = new THREE.SphereGeometry(0.018, 10, 8).translate(s * long, 0, 0);
  if (!lower) return { tubes: merged([...tubes, ball]), steel: null };
  return { tubes: merged(tubes), steel: merged([ball, rod(at(-0.060, 0.050, -0.070), at(long + 0.004, 0.006, -0.090), 0.0065, 6)]) }; // and the track rod
}

/** The swingarm, about its pivot (`HORNET_PIVOT`), out to the axle at (0, `y`, `z`): two pressed arms, the housing the axle runs in, the disc and its caliper on the right. */
export function addHornetSwingarm(g: THREE.Object3D, MAT: MatSet, y: number, z: number): void {
  const arm: [number, number][] = [[0.026, 0.018], [0, 0.034], [-0.070, 0.036], [-0.200, 0.022], [-0.350, -0.016], [-0.450, y + 0.044], [z - 0.010, y + 0.044], [z - 0.045, y + 0.020], [z - 0.045, y - 0.024], [z - 0.010, y - 0.040], [-0.390, y - 0.026], [-0.240, -0.056], [-0.080, -0.028], [0, -0.028], [0.026, -0.014]];
  const housing = (r: number, x: number) => rod([-x, y, z], [x, y, z], r, 16);
  put(merged([
    ...[1, -1].map((s) => cast(arm, s, 0.064, 0.018)),
    rod([-0.066, -0.030, -0.215], [0.066, -0.030, -0.215], 0.018, 10), rod([-0.066, y + 0.006, z + 0.105], [0.066, y + 0.006, z + 0.105], 0.014, 8),
    housing(0.035, 0.098), rod([-0.066, 0, 0], [0.066, 0, 0], 0.024, 10),
    ...[-0.020, 0.020].map((x) => bevelBox(0.006, 0.044, 0.052, 0.002).translate(x, -0.046, -0.285)), bevelBox(0.046, 0.020, 0.130, 0.003).translate(0, -0.060, -0.255), // where the shock's foot is held
    bentTube([[0.080, y - 0.030, z + 0.075], [0.112, y - 0.118, z + 0.030], [0.112, y - 0.122, z - 0.060], [-0.155, y - 0.122, z - 0.060], [-0.155, y - 0.118, z + 0.030], [-0.080, y - 0.030, z + 0.075]], 0.0075, { bend: 0.03, steps: 2, radial: 6 }), // the guard under the sprocket and the disc
  ]), MAT.frame, g);
  put(rod([-0.360, y, z], [0.360, y, z], 0.0155, 10), MAT.steel, g);
  put(merged([
    ...[1, -1].map((s) => new THREE.CylinderGeometry(0.027, 0.027, 0.022, 6).rotateZ(Math.PI / 2).translate(s * 0.196, y, z)),
    new THREE.CylinderGeometry(0.030, 0.030, 0.030, 12).rotateZ(Math.PI / 2).translate(-0.150, y, z),
    box(0.052, 0.080, 0.074, -0.146, y + 0.090, z + 0.062, 0.008), box(0.030, 0.044, 0.050, -0.184, y + 0.092, z + 0.060, 0.006),
  ]), MAT.engineDark, g);
  put(new THREE.CylinderGeometry(0.103, 0.103, 0.005, 26).rotateZ(Math.PI / 2).translate(-0.143, y, z), MAT.alloy, g);
}

// Engine -----------------------------------------------------------------------

/** Where the carb is, behind the barrel, and where the choke's plunger comes out of its left side. */
export const HORNET_BAY = { x: 0, y: 0.545, z: -0.030, r: 0.027, len: 0.092, plunger: { x: 0.046, y: 0.545, z: -0.045 } } as const;
/** The fuel tap, on a plate under the frame tube at the left knee, where the hand finds it (the real one is 8 cm further in, against the head, where you could not see it from the seat). */
export const HORNET_TAP_AT: readonly number[] = [0.172, 0.697, 0.030];

/** The engine: black cases with the flywheel's cover and the sprocket's on the left and the clutch's on the right, the finned barrel and its big head leaning forward, and a marker for each part a job by hand works on. */
export function buildHornetEngine(root: THREE.Object3D, MAT: MatSet): THREE.Group {
  const black = paletteMaterial('plastic', { colour: 0x34373a }); // alloy painted black: worn, it goes chalky, where anything steel here would rust brown
  const engine = new THREE.Group();
  engine.name = 'engine';
  root.add(engine);
  put(loftGeometry([{ z: 0.200, w: 0.120, y0: 0.345, y1: 0.455 }, { z: 0.170, w: 0.190, y0: 0.312, y1: 0.488 }, { z: 0.050, w: 0.206, y0: 0.304, y1: 0.496 }, { z: -0.080, w: 0.190, y0: 0.318, y1: 0.470 }, { z: -0.115, w: 0.130, y0: 0.350, y1: 0.440 }], { exponent: 4 }), black, engine, 'crankcase');
  const covers = [
    cast([[0.150, 0.360], [0.166, 0.424], [0.140, 0.490], [0.075, 0.514], [0.010, 0.496], [-0.020, 0.470], [-0.080, 0.458], [-0.105, 0.420], [-0.098, 0.338], [-0.020, 0.326], [0.060, 0.332]], 1, 0.098, 0.018),
    disc([[0.086, 0], [0.086, 0.016], [0.078, 0.026], [0.046, 0.029], [0.030, 0.021], [0.001, 0.021]], 1, 0.116, 0.424, 0.075, 26),
    cast([[0.028, 0.462], [-0.078, 0.448], [-0.098, 0.418], [-0.092, 0.346], [-0.010, 0.336], [0.004, 0.380]].map(([z, y]): [number, number] => [z - 0.006, y]), 1, 0.116, 0.014),
    cast([[-0.095, 0.400], [-0.085, 0.452], [-0.030, 0.474], [0.040, 0.468], [0.075, 0.492], [0.155, 0.475], [0.174, 0.430], [0.170, 0.345], [0.120, 0.322], [0.050, 0.308], [-0.040, 0.310], [-0.085, 0.345]], -1, 0.100, 0.028),
    disc([[0.074, 0], [0.074, 0.010], [0.066, 0.016], [0.001, 0.017]], -1, -0.134, 0.386, -0.017, 24),
    disc([[0.045, 0], [0.045, 0.014], [0.038, 0.021], [0.001, 0.021]], -1, -0.134, 0.374, 0.122, 18),
  ];
  put(merged(covers), MAT.plastic, engine);
  put(merged([box(0.002, 0.014, 0.052, 0.1378, 0.414, -0.054, 0.0005), box(0.002, 0.014, 0.052, 0.1378, 0.378, -0.052, 0.0005)]), MAT.hole, engine);
  const on = (s: number, x: number, pts: readonly (readonly [number, number])[]): Vec3[] => pts.map(([z, y]) => [s * x, y, z]);
  const heads = [...on(1, 0.1235, [[0.142, 0.482], [0.004, 0.484], [0.152, 0.362], [0.008, 0.340]]), ...on(-1, 0.1355, [[-0.078, 0.440], [0.074, 0.480], [0.146, 0.466], [0.160, 0.350], [0.042, 0.318], [-0.072, 0.346]])];
  engine.add(bolts(heads, heads.map(([x]): Vec3 => [Math.sign(x), 0, 0]), MAT.chrome, { size: 0.009, kind: 'hex', washer: false }));
  partMark(engine, 'drainPlug', 0, 0.307, 0.020);
  partMark(engine, 'sump', 0, 0.306, 0.120);
  partMark(engine, 'engineMounts', 0.104, 0.350, 0.172);
  partMark(engine, 'beltCover', 0.146, 0.424, 0.075); // the flywheel's cover, on the left
  partMark(engine, 'driveBelt', 0.116, 0.424, 0.075);
  partMark(engine, 'clutchCover', -0.152, 0.386, -0.017);
  partMark(engine, 'clutchPlates', -0.120, 0.386, -0.017);

  // The barrel and the head on it, leaning forward together.
  const cyl = new THREE.Group();
  cyl.position.set(0, 0.478, 0.105);
  cyl.rotation.x = 0.19;
  engine.add(cyl);
  const fins = (from: number, n: number, w: number, d0: number, d1: number) => Array.from({ length: n }, (_, i): [number, number, number] => [from + i * 0.0165, w, d0 + ((d1 - d0) * i) / Math.max(1, n - 1)]);
  put(merged([box(0.130, 0.135, 0.130, 0, 0.060, 0, 0.02), finStack(fins(0.022, 6, 0.186, 0.180, 0.218)), box(0.070, 0.050, 0.030, 0, 0.040, 0.078, 0.006)]), black, cyl, 'cylinder').userData.keepFar = true; // the head and its rubbers are drawn far off, and stand on it
  // The head's fins run fore and aft, standing up over its wide lower ones.
  const crown = [-3, -2, -1, 0, 1, 2, 3].map((i) => box(0.005, 0.046 - Math.abs(i) * 0.0055, 0.246 - Math.abs(i) * 0.013, i * 0.0255, 0.180 - Math.abs(i) * 0.0027, 0, 0.0015));
  put(merged([box(0.120, 0.060, 0.170, 0, 0.150, 0, 0.02), finStack(fins(0.122, 3, 0.200, 0.262, 0.272), 0.005, 0.045), ...crown]), black, cyl, 'cylinderHead');
  put(merged([1, -1].flatMap((s) => [-0.045, 0.040].map((z) => box(0.010, 0.078, 0.024, s * 0.093, 0.066, z, 0.003)))), MAT.rubber, cyl);
  partMark(cyl, 'engineTop', 0.050, 0.222, 0.020);
  partMark(cyl, 'piston', 0, 0.030, 0.070);
  partMark(cyl, 'headNuts', 0.052, 0.205, 0.060);
  // The plug, in the left of the head, with its cap on it and the lead away to the back.
  const [a, b]: [Vec3, Vec3] = [[0.064, 0.190, 0.030], [0.092, 0.232, 0.034]];
  put(merged([rod(a, b, 0.0105, 8), rod(b, [0.104, 0.224, 0.010], 0.0075, 6)]), MAT.rubber, cyl, 'plugCap');
  put(cableGeometry([[0.104, 0.224, 0.010], [0.096, 0.196, -0.080], [0.040, 0.140, -0.130]], 0.0035, { sag: 0.01, radial: 5 }), MAT.rubber, cyl);
  const along = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const seat = partMark(cyl, 'plugSeat', a[0], a[1], a[2]);
  seat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
  return engine;
}

/** The carb and what goes to it: its bowl, its slide's cap and the choke's housing, the boot back to the air box, the fuel's hose from the tap and the two cables. */
export function addHornetBay(root: THREE.Object3D, MAT: MatSet): void {
  const C = HORNET_BAY;
  const carb = put(new THREE.CylinderGeometry(C.r, C.r, C.len, 16).rotateX(Math.PI / 2), MAT.engine, root, 'carb');
  carb.position.set(C.x, C.y, C.z);
  partMark(carb, 'floatBowl', 0, -0.068, 0);
  const p = C.plunger;
  put(merged([
    box(0.066, 0.060, 0.012, 0, C.y, C.z + C.len / 2, 0.006), box(0.050, 0.038, 0.058, 0, C.y - 0.043, C.z, 0.006), box(0.058, 0.008, 0.064, 0, C.y - 0.028, C.z, 0.002),
    new THREE.CylinderGeometry(0.023, 0.025, 0.060, 14).translate(0, C.y + 0.034, C.z), new THREE.CylinderGeometry(0.026, 0.026, 0.018, 14).translate(0, C.y + 0.068, C.z),
    new THREE.CylinderGeometry(0.012, 0.012, 0.032, 12).rotateZ(Math.PI / 2).translate(p.x - 0.008, p.y, p.z), new THREE.CylinderGeometry(0.0165, 0.0165, 0.008, 6).rotateZ(Math.PI / 2).translate(p.x + 0.010, p.y, p.z),
    new THREE.CylinderGeometry(0.006, 0.006, 0.012, 6).translate(0, C.y - 0.066, C.z),
  ]), MAT.engine, root);
  const boot = hoseGeometry([[0, C.y, C.z - C.len / 2 + 0.004], [-0.052, 0.588, -0.150], [-0.078, 0.672, -0.262]], 0.026, { sag: 0 });
  put(boot.hose, MAT.rubber, root, 'intakeBoot');
  put(boot.clamps, MAT.steel, root);
  put(box(0.176, 0.104, 0.230, 0, 0.7125, -0.372, 0.015), MAT.plastic, root, 'airbox');
  const [tx, ty, tz] = HORNET_TAP_AT;
  put(hoseGeometry([[tx, ty - 0.050, tz], [0.150, 0.610, -0.020], [0.085, 0.596, -0.050], [0.024, C.y + 0.030, C.z]], 0.0045, { sag: 0.012, radial: 6, clamps: false }).hose, MAT.rubber, root, 'fuelHose');
  put(merged([box(0.004, 0.062, 0.052, tx + 0.0225, ty + 0.012, tz, 0.001), box(0.030, 0.004, 0.040, tx + 0.010, ty + 0.0405, tz, 0.001)]), MAT.alloy, root);
  put(cableGeometry([[-0.040, 0.915, 0.450], [-0.075, 0.780, 0.400], [-0.065, 0.730, 0.200], [-0.035, 0.690, 0.000], [0, C.y + 0.076, C.z]], 0.0035, { sag: 0.01 }), MAT.rubber, root, 'throttleCableLower');
  put(cableGeometry([[0.040, 0.915, 0.450], [0.045, 0.760, 0.560], [0.050, 0.600, 0.690], [0.095, 0.440, 0.735], [0.200, 0.395, 0.690], [0.330, 0.345, 0.650]], 0.0042, { sag: 0.015 }), MAT.rubber, root, 'brakeCableLower');
}

/** The exhaust, in the engine's frame: down the front of the engine, round and up, fat beside the head behind its slotted shield, and back thin to the black silencer under the right mudguard. Returns where its smoke comes out. */
export function addHornetExhaust(engine: THREE.Object3D, MAT: MatSet): THREE.Vector3 {
  const path: Vec3[] = [[0, 0.530, 0.205], [0, 0.440, 0.300], [0, 0.325, 0.385], [-0.010, 0.298, 0.420], [-0.025, 0.380, 0.428], [-0.060, 0.545, 0.375], [-0.100, 0.680, 0.290], [-0.121, 0.712, 0.170], [-0.124, 0.700, 0.050], [-0.106, 0.664, -0.070], [-0.100, 0.640, -0.160], [-0.135, 0.645, -0.290], [-0.190, 0.657, -0.445]];
  put(expansionChamber(path, [0.021, 0.025, 0.027, 0.029, 0.034, 0.044, 0.058, 0.062, 0.050, 0.030, 0.016, 0.014, 0.014], { steps: 60 }), MAT.plastic, engine);
  const shield = piercedSheet([[0.062, 0.634], [0.052, 0.684], [-0.030, 0.726], [-0.128, 0.746], [-0.166, 0.728], [-0.178, 0.690], [-0.150, 0.652], [-0.020, 0.640]], [[-0.140, -0.118, 0.672, 0.726], [-0.106, -0.084, 0.668, 0.724], [0.006, 0.020, 0.656, 0.692]].map(([x0, x1, y0, y1]) => slotHole(x0, y0, x1, y1)), 0.004);
  put(shield.rotateY(Math.PI / 2).translate(-0.1905, 0, 0), bothFaces(MAT.plastic), engine);
  engine.add(bolts([[-0.1905, 0.708, 0.150], [-0.1905, 0.668, -0.040]], [-1, 0, 0], MAT.chrome, { size: 0.010, kind: 'rivet', washer: false }));
  const [x, y, z] = [-0.196, 0.658, -0.608];
  const can = put(merged([
    lathe([[0.001, -0.170], [0.050, -0.170], [0.0585, -0.166], [0.0585, -0.158], [0.055, -0.156], [0.055, 0.150], [0.050, 0.164], [0.020, 0.170], [0.001, 0.170]], 22).rotateX(Math.PI / 2),
    box(0.016, 0.040, 0.050, 0.052, 0.056, 0.020, 0.003),
  ]), MAT.plastic, engine, 'silencer');
  can.position.set(x, y, z);
  partMark(can, 'exhaustJoint', 0, 0, 0.170);
  can.add(bolts([[0, 0.038, -0.170], [0.034, -0.019, -0.170], [-0.034, -0.019, -0.170]], [0, 0, -1], MAT.steel, { size: 0.009, kind: 'rivet', washer: false }));
  const tip = put(lathe([[0.020, 0], [0.020, 0.052], [0.0165, 0.052], [0.0165, 0.010]], 14).rotateX(-Math.PI / 2 - 0.12), bothFaces(MAT.plastic), engine);
  partMark(engine, 'silencerTip', x - 0.010, y + 0.010, z - 0.214);
  tip.position.set(x - 0.010, y + 0.004, z - 0.166);
  const baffle = put(new THREE.CircleGeometry(0.0175, 14).rotateY(Math.PI).rotateX(-0.12), MAT.hole, engine, 'silencerBaffle');
  baffle.position.set(x - 0.010, y + 0.008, z - 0.190);
  return new THREE.Vector3(x - 0.010, y + 0.012, z - 0.226);
}

// Feet -------------------------------------------------------------------------

/** Where a driver's boots rest, on the teeth of the pegs, and a passenger's, on the crowns of the rear mudguards, which have no pegs of their own. */
export const HORNET_FOOT: readonly [number, number, number] = [0.290, 0.346, -0.060];
export const HORNET_PILLION: readonly [number, number, number] = [0.360, 0.804, -0.450];

/** The guard behind each foot, from the mudguard's foot down round the front of the tyre: from the middle out. */
const HEEL: Net = [
  [[0.330, 0.522, -0.280], [0.385, 0.526, -0.289], [0.411, 0.536, -0.305], [0.424, 0.546, -0.350]],
  [[0.330, 0.430, -0.236], [0.385, 0.432, -0.252], [0.412, 0.436, -0.276], [0.426, 0.440, -0.335]],
  [[0.330, 0.340, -0.204], [0.382, 0.341, -0.225], [0.407, 0.344, -0.252], [0.420, 0.348, -0.305]],
  [[0.332, 0.262, -0.180], [0.376, 0.263, -0.200], [0.398, 0.265, -0.224], [0.408, 0.268, -0.262]],
];

/** What the feet have: a toothed peg each side on its bracket, a silver plate under it, a black slotted guard behind the heel, the gear lever on the left and the brake pedal on the right, and the kickstart. */
export function addHornetFeet(root: THREE.Object3D, engine: THREE.Object3D, MAT: MatSet): void {
  const peg = toothedPeg(0.110, 0.038, 8);
  for (const s of [1, -1]) put(peg, MAT.steel, root, s > 0 ? 'pegLeft' : 'pegRight').position.set(s * 0.290, 0.330, -0.060);
  const plate = piercedSheet([[0.150, 0.050], [0.300, 0.028], [0.348, 0.040], [0.368, 0.090], [0.368, 0.195], [0.330, 0.236], [0.165, 0.200], [0.150, 0.150]], [roundHole(0.215, 0.100, 0.022), roundHole(0.285, 0.090, 0.022), roundHole(0.220, 0.160, 0.022), roundHole(0.292, 0.158, 0.026)], 0.003).rotateX(-Math.PI / 2).translate(0, 0.2495, 0);
  const loop = bentTube([[0.126, 0.262, -0.030], [0.310, 0.256, -0.026], [0.372, 0.256, -0.060], [0.372, 0.256, -0.205], [0.322, 0.258, -0.245], [0.150, 0.300, -0.200], [0.137, 0.360, -0.140]], 0.0085, { bend: 0.035, steps: 3, radial: 7 });
  put(merged([plate, loop].flatMap((g) => [g, otherSide(g)])), MAT.frame, root, 'footPlate');
  // The slotted part of the heel guard, a flat pierced sheet leaning as the guard does, and the solid part bent round the tyre beside it.
  const slots = [0, 1, 2, 3].flatMap((i) => [[0.262, 0.286], [0.296, 0.320]].map(([x0, x1]) => slotHole(x0, 0.282 + i * 0.060, x1, 0.326 + i * 0.060)));
  const sheet = piercedSheet([[0.250, 0.262], [0.334, 0.262], [0.334, 0.522], [0.262, 0.520], [0.250, 0.460]], slots, 0.004);
  const pos = sheet.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) - 0.180 - ((pos.getY(i) - 0.262) / 0.258) * 0.099);
  sheet.computeVertexNormals();
  put(bothSides(merged([sheet, netSkin(fairNet(HEEL, { along: 2, across: 2 }), { crease: 0.7 })])), bothFaces(MAT.plastic), root);
  // The brackets the pegs are bolted in, the gear lever with its rubber, and the brake pedal with its toothed foot.
  put(merged([
    ...pair([[0.130, 0.292, -0.090], [0.170, 0.300, -0.080], [0.240, 0.326, -0.062]], 0.0115, { bend: 0.03, steps: 2, radial: 7 }),
    bentTube([[0.118, 0.348, -0.092], [0.165, 0.348, -0.090], [0.172, 0.346, -0.060], [0.188, 0.336, 0.112]], 0.0065, { bend: 0.015, steps: 2, radial: 6 }),
    bentTube([[-0.140, 0.318, -0.090], [-0.205, 0.330, -0.075], [-0.225, 0.322, 0.080]], 0.0085, { bend: 0.03, steps: 2, radial: 6 }), toothedPeg(0.046, 0.030, 4).translate(-0.238, 0.324, 0.092),
  ]), MAT.steel, root);
  put(rod([0.180, 0.334, 0.112], [0.238, 0.334, 0.114], 0.0105, 10), MAT.rubber, root);
  // The kickstart, folded up beside the carb, leaning out to clear the frame's tube on its way back and down: its foot turns out as you put yours on it and it swings back and down (quad.ts poses it).
  const kick = new THREE.Group();
  kick.name = 'kickStart';
  kick.userData.keep = true;
  kick.userData.restAngle = 0;
  kick.userData.sweep = -2.6; // right down beside the peg, inside the heel guard
  kick.position.set(-0.146, 0.447, -0.092);
  put(merged([
    rod([0.030, 0, 0], [-0.020, 0, 0], 0.013, 10), bentTube([[-0.012, 0, 0], [-0.024, 0.018, 0.018], [-0.036, 0.070, 0.062], [-0.040, 0.159, 0.069]], 0.0085, { bend: 0.03, steps: 3, radial: 8 }),
    rod([-0.0400, 0.1510, 0.0685], [-0.0400, 0.1560, 0.0690], 0.0120, 8),
  ]), MAT.steel, kick);
  const foot = kickFoot(kick, [-0.0400, 0.1610, 0.0690]);
  put(merged([rod([0, -0.0050, 0], [0, 0.0070, 0], 0.0120, 8), box(0.012, 0.010, 0.056, -0.004, 0.002, 0.028, 0.003), box(0.011, 0.044, 0.034, -0.006, -0.020, 0.039, 0.006)]), MAT.steel, foot);
  engine.add(kick);
}

// Ends -------------------------------------------------------------------------

/** The bumper's tube is this thick, and its front and the grab bar's back are where the machine's published length is measured. */
export const HORNET_ENDS = { front: 0.944, back: -0.974, r: 0.021 } as const;
/** Its spotlamps stand on the bumper's bar: its headlamp is on the bars and turns with them, and nothing is beside it to bolt them to. */
export const HORNET_KIT: KitFit = { spot: { y: 0.549, z: HORNET_ENDS.front, rise: 0.082, back: -0.030 } };

/** The front bumper with its black cover, the grab bar and tail lamp behind, the round reflectors, and the oil tank under the left mudguard, in the springs' `white`. */
export function addHornetEnds(root: THREE.Object3D, MAT: MatSet, white: THREE.Material): void {
  const E = HORNET_ENDS;
  const bar: Vec3[] = [[0.190, 0.535, 0.852], [0.192, 0.549, E.front], [-0.192, 0.549, E.front], [-0.190, 0.535, 0.852]];
  const leg: Vec3[] = [[0.099, 0.7235, 0.605], [0.0905, 0.704, 0.643], [0.087, 0.672, 0.735], [0.085, 0.610, 0.862], [0.084, 0.548, 0.940], [0.082, 0.470, 0.948], [0.081, 0.350, 0.880], [0.080, 0.284, 0.755], [0.085, 0.277, 0.701]];
  put(merged([bentTube(bar, E.r, { bend: 0.055, steps: 4, radial: 8 }), ...pair(leg, 0.0155, { bend: 0.06, steps: 3, radial: 8 })]), MAT.frame, root, 'bumper');
  const cover = [[0.632, 0.7155], [0.655, 0.7075], [0.735, 0.6740], [0.752, 0.6640]].map(([z, y], i, all): Vec3[] => {
    const lift = i === 0 || i === all.length - 1 ? 0.004 : 0;
    return ([[0, 0.012], [0.055, 0.013], [0.074, 0.018], [0.090, 0.0235], [0.106, 0.018], [0.114, 0.002], [0.110, -0.016]] satisfies [number, number][]).map(([x, up]): Vec3 => [x, y + (up - lift) * 0.93, z + (up - lift) * 0.36]);
  });
  put(bothSides(merged([netSkin(fairNet(cover, { along: 1, across: 2 }), { crease: 0.6 })])), bothFaces(MAT.plastic), root);
  root.add(bolts([[0.050, 0.7045, 0.700], [-0.050, 0.7045, 0.700]], [0, 0.93, 0.36], MAT.chrome, { size: 0.013, kind: 'rivet', washer: false }));
  const caps = [1, -1].map((s) => rod([s * 0.190, 0.536, 0.862], [s * 0.190, 0.532, 0.826], 0.0245, 14));
  // Behind: the grab bar on its two feet, the lamp on its black mount and the reflector on the flap under it.
  const grab: Vec3[] = [[0.101, 0.738, -0.700], [0.128, 0.768, -0.790], [0.134, 0.787, E.back], [-0.134, 0.787, E.back], [-0.128, 0.768, -0.790], [-0.101, 0.738, -0.700]];
  put(merged([bentTube(grab, 0.0165, { bend: 0.034, steps: 3, radial: 8 }), ...[1, -1].flatMap((s) => [box(0.042, 0.042, 0.040, s * 0.103, 0.741, -0.706, 0.006), box(0.044, 0.005, 0.050, s * 0.104, 0.7565, -0.770, 0.001), box(0.004, 0.034, 0.018, s * 0.1425, 0.800, -0.860, 0.001)])]), MAT.frame, root, 'grabBar');
  put(box(0.138, 0.076, 0.066, 0, 0.694, -0.861, 0.008), MAT.tail, root);
  const mounts = [1, -1].flatMap((s) => [rod([s * 0.1435, 0.8185, -0.862], [s * 0.1535, 0.8185, -0.862], 0.026, 16), rod([s * 0.0945, 0.640, 0.812], [s * 0.1130, 0.640, 0.812], 0.0225, 14)]);
  put(merged([
    ...caps, ...mounts, box(0.146, 0.086, 0.026, 0, 0.695, -0.8155, 0.006), box(0.150, 0.098, 0.006, 0, 0.632, -0.8060, 0.002), box(0.070, 0.016, 0.030, 0, 0.742, -0.795, 0.002),
    // the strap the oil tank hangs in
    bentTube([[0.104, 0.738, -0.740], [0.190, 0.722, -0.728], [0.196, 0.556, -0.728], [0.194, 0.560, -0.650], [0.176, 0.628, -0.530], [0.122, 0.640, -0.478]], 0.0070, { bend: 0.020, steps: 3, radial: 6 }), box(0.086, 0.006, 0.070, 0.190, 0.5685, -0.682, 0.002),
    box(0.040, 0.030, 0.050, -0.128, 0.706, -0.590, 0.003), // the silencer's hanger
  ]), MAT.plastic, root);
  const red = paletteMaterial('plastic', { colour: 0xb01414 });
  const amber = paletteMaterial('plastic', { colour: 0xd06a10 });
  put(merged([...[1, -1].map((s) => rod([s * 0.152, 0.8185, -0.862], [s * 0.1565, 0.8185, -0.862], 0.0225, 16)), box(0.086, 0.032, 0.006, 0, 0.622, -0.8110, 0.001)]), red, root);
  put(merged([1, -1].map((s) => rod([s * 0.1115, 0.640, 0.812], [s * 0.1160, 0.640, 0.812], 0.0190, 14))), amber, root);
  put(loftGeometry([{ z: -0.715, w: 0.070, y0: 0.577, y1: 0.694, x: 0.190 }, { z: -0.702, w: 0.092, y0: 0.572, y1: 0.704, x: 0.190 }, { z: -0.650, w: 0.092, y0: 0.573, y1: 0.704, x: 0.190 }, { z: -0.560, w: 0.084, y0: 0.634, y1: 0.704, x: 0.188 }, { z: -0.535, w: 0.060, y0: 0.656, y1: 0.696, x: 0.186 }], { exponent: 5 }),
    white, root);
}
