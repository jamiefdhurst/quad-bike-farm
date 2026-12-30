import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, lathe, loftGeometry, rod } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import type { KitFit } from './kitFit.ts';
import { box, cast, disc, flipX, merged, pair, put, strip, weldedTube } from './quadPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import { bothFaces } from './detail/plastics.ts';
import { finStack, piercedSheet, roundHole } from './detail/sports.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { partMark } from './partMarks.ts';
import { bolts } from './hornetChassis.ts';

// What shows under and between the kids' quad's plastics (#2336): the black tube frame with its loop at each end, the little two-stroke lying nearly flat
// with the carb over it, the pull start and the pipe on its left, the silencer under the seat, the solid beam at the front, the axle with its
// chain and drum at the back, the round rubber footrests and the pressed steel wheels, all off the same photos and in the same frame as
// juniorBody.ts. The footrests, grips, seat and eyes are fixed points and are not moved here.

const TUBE = 0.0165;

/** Where the swingarm turns: the real one has none, its axle bolted to the frame; ours lets the back wheels follow the ground. */
export const JUNIOR_PIVOT: readonly [number, number, number] = [0, 0.350, -0.200];
/** How far from the middle the chain runs, on the left, and where the brake's drum is on the right. */
export const JUNIOR_CHAIN = 0.090;
const DRUM = -0.115;
/** The front of the bumper and the back of the loop at the tail, where the published length is measured, and how high each stands. */
export const JUNIOR_ENDS = { front: 0.822, bumper: 0.622, back: -0.872, loop: 0.612 } as const;
/** What is fitted to it: the spotlamps on the bumper's top. */
export const JUNIOR_KIT: KitFit = { spot: { y: JUNIOR_ENDS.bumper, z: JUNIOR_ENDS.front, rise: 0.082, back: -0.030 } };

// Frame ------------------------------------------------------------------------

/** The bottom tube of the left side, from the front beam's mounts back under the engine and up behind it to the seat's rail. */
const RAIL: readonly Vec3[] = [[0.118, 0.330, 0.590], [0.118, 0.272, 0.470], [0.120, 0.228, 0.130], [0.122, 0.176, -0.215], [0.128, 0.190, -0.300], [0.134, 0.420, -0.470], [0.118, 0.614, -0.554]];
/** The seat's left rail and the loop at the tail. */
const SEAT_RAIL: readonly Vec3[] = [[0.006, 0.655, 0.076], [0.100, 0.632, -0.110], [0.116, 0.622, -0.300], [0.118, 0.620, -0.700], [0.112, 0.606, -0.800], [0.088, JUNIOR_ENDS.loop, JUNIOR_ENDS.back + TUBE]];
/** The bumper's left leg, up from the front beam's mounts and over. */
const BUMPER: readonly Vec3[] = [[0.150, 0.330, 0.640], [0.160, 0.390, 0.690], [0.148, 0.560, 0.780], [0.112, JUNIOR_ENDS.bumper, JUNIOR_ENDS.front - TUBE]];
const over = (half: readonly Vec3[]): Vec3[] => [...half, ...flipX(half).reverse()];

/** The frame, the stays to its nose, the bumper and its crossbar, the loop at the tail with its towing eye and the pull cord that stops the engine, and the steering column. */
export function addJuniorFrame(root: THREE.Object3D, MAT: MatSet): void {
  const opts = { bend: 0.055, steps: 3, radial: 7 };
  put(merged([
    ...pair(RAIL, TUBE, opts),
    bentTube(over(SEAT_RAIL), TUBE, opts),
    bentTube([[0, 0.720, 0.500], [0, 0.690, 0.330], [0, 0.655, 0.060]], 0.021, { bend: 0.06, steps: 3, radial: 8 }), // the backbone under the tank
    new THREE.SphereGeometry(0.0300, 12, 8).translate(0, 0.655, 0.066), // where the seat's rails are welded to it
    ...[1, -1].map((s) => new THREE.SphereGeometry(0.0235, 10, 7).translate(s * 0.118, 0.614, -0.554)), // and to the tubes that hold them up
    weldedTube([[-0.110, 0.627, -0.215], [0.110, 0.627, -0.215]], 0.013, 0.016),
    // The stays from the beam's mounts up to the column's head, and back from there to the bottom tubes.
    ...[1, -1].flatMap((s) => [
      weldedTube([[s * 0.118, 0.330, 0.590], [s * 0.070, 0.530, 0.540], [s * 0.012, 0.700, 0.505]], 0.0130, [0.016, 0.020], { bend: 0.06 }),
      weldedTube([[s * 0.1185, 0.262, 0.390], [s * 0.080, 0.530, 0.440], [s * 0.012, 0.700, 0.490]], 0.0120, [0.016, 0.020], { bend: 0.06 }),
    ]),
    rod([0, 0.742, 0.4935], [0, 0.655, 0.5190], 0.0260, 12), // the column's head
    weldedTube([[-0.118, 0.330, 0.590], [0.118, 0.330, 0.590]], 0.0165, 0.016), weldedTube([[-0.1205, 0.222, 0.090], [0.1205, 0.222, 0.090]], 0.0125, 0.016), weldedTube([[-0.122, 0.178, -0.200], [0.122, 0.178, -0.200]], 0.0125, 0.016),
    // The footrests' tube, across under the engine and up at each end.
    bentTube([[0.248, 0.330, -0.060], [0.205, 0.328, -0.060], [0.150, 0.204, -0.060], [-0.150, 0.204, -0.060], [-0.205, 0.328, -0.060], [-0.248, 0.330, -0.060]], 0.0125, { bend: 0.034, steps: 3, radial: 7 }),
    // The pierced plate that hangs the engine from the seat's rails.
    piercedSheet([[-0.020, 0.640], [-0.024, 0.600], [0.030, 0.460], [0.085, 0.460], [0.116, 0.600], [0.112, 0.640]], [roundHole(0.052, 0.540, 0.016, 10)], 0.005).rotateY(Math.PI / 2).translate(0.050, 0, -0.030),
  ]), MAT.frame, root, 'frameTubes');
  put(merged([
    bentTube(over(BUMPER), TUBE, opts),
    weldedTube([[0.1545, 0.470, 0.7324], [-0.1545, 0.470, 0.7324]], 0.0105, 0.0165),
    ...[1, -1].map((s) => box(0.070, 0.050, 0.075, s * 0.136, 0.328, 0.618, 0.006)), // the brackets it and the beam bolt to
  ]), MAT.frame, root, 'bumper');
  const eye = piercedSheet([[-0.030, 0.012], [-0.022, -0.050], [0, -0.066], [0.022, -0.050], [0.030, 0.012]], [roundHole(0, -0.038, 0.012, 12)], 0.006).rotateX(-0.12).translate(0, JUNIOR_ENDS.loop - 0.006, JUNIOR_ENDS.back + 0.016);
  put(merged([
    rod([0, 0.905, 0.4456], [0, 0.300, 0.6230], 0.0150, 10), // the column, out through the top of the ridge
    ...[[0.742, 0.4935, 0.006], [0.655, 0.5190, -0.006]].map(([y, z, up]) => rod([0, y - 0.008 + up, z - (up - 0.008) * 0.293], [0, y + 0.008 + up, z - (up + 0.008) * 0.293], 0.0305, 14)), // its bearings' cups
    eye, box(0.010, 0.050, 0.050, 0.124, 0.612, -0.440, 0.002), // (and the plate the silencer hangs from)
    ...[1, -1].flatMap((s) => [box(0.020, 0.030, 0.060, s * 0.121, 0.205, 0.090, 0.003), box(0.020, 0.030, 0.060, s * 0.122, 0.200, -0.060, 0.003)]), // the lugs the engine and the footrests bolt to
  ]), MAT.steel, root);
  // What stops the engine when a parent pulls it: the switch clipped inside the loop on the right, a white collar with a black plug in it, and its black
  // cord with a crimp and a grey hand loop, laid along the deck and up over the seat's back.
  put(merged([
    rod([-0.076, 0.630, -0.822], [-0.066, 0.652, -0.842], 0.0125, 10), box(0.012, 0.030, 0.026, -0.090, 0.622, -0.815, 0.003),
    cableGeometry([[-0.066, 0.652, -0.842], [-0.050, 0.688, -0.838], [0.010, 0.704, -0.805], [0.062, 0.706, -0.803]], 0.0042, { sag: 0, steps: 4, radial: 5 }),
  ]), MAT.rubber, root, 'stopCord');
  put(merged([
    rod([-0.084, 0.614, -0.807], [-0.076, 0.630, -0.822], 0.0150, 12), rod([0.062, 0.706, -0.803], [0.076, 0.704, -0.804], 0.0065, 6),
    cableGeometry([[0.076, 0.704, -0.804], [0.100, 0.692, -0.818], [0.112, 0.668, -0.842], [0.094, 0.668, -0.846], [0.076, 0.704, -0.804]], 0.0052, { sag: 0, steps: 4, radial: 6 }),
  ]), MAT.alloy, root);
}

/** One half of the beam across the front, from the middle out to its fork, with the fork's plates and the track rod behind it: it swings about the middle with its wheel. */
export function juniorBeam(s: number, long: number): THREE.BufferGeometry {
  return merged([
    rod([-s * 0.004, 0, 0], [s * (long - 0.030), 0, 0], 0.0195, 10),
    box(0.010, 0.128, 0.062, s * (long - 0.030), 0.002, 0, 0.002), ...[0.060, -0.056].map((y) => box(0.052, 0.009, 0.058, s * (long - 0.008), y, 0, 0.002)),
    rod([s * (long - 0.002), 0.050, 0], [s * (long - 0.002), 0.076, 0], 0.0100, 6),
    rod([s * 0.028, 0.062, -0.062], [s * (long - 0.152), 0.046, -0.068], 0.0085, 7), box(0.024, 0.012, 0.086, s * (long - 0.150), 0.044, -0.038, 0.003), // (its arm is inboard of the tyre at full lock)
  ]);
}

/** The tubes that carry the axle, the axle with the drum brake on its right, and the guard over the sprocket on its left, in the swingarm's own frame: the axle is at (y, z) from the pivot. */
export function addJuniorSwingarm(g: THREE.Object3D, MAT: MatSet, y: number, z: number): void {
  put(merged([
    ...[1, -1].map((s) => bentTube([[s * 0.040, 0, 0.010], [s * 0.046, -0.010, -0.120], [s * 0.046, y, z + 0.020]], 0.0165, { bend: 0.05, steps: 2, radial: 7 })),
    rod([-0.070, 0, 0], [0.058, 0, 0], 0.0230, 10), rod([-0.092, y, z], [0.060, y, z], 0.0330, 14),
    weldedTube([[-0.046, -0.020, -0.210], [0.046, -0.020, -0.210]], 0.0120, 0.016),
    // The drum, with its backing plate, lever and stay.
    disc([[0.001, 0], [0.074, 0], [0.074, 0.010], [0.068, 0.014], [0.068, 0.046], [0.056, 0.054], [0.020, 0.056], [0.001, 0.056]], -1, DRUM + 0.024, y, z, 20),
    rod([DRUM + 0.030, y + 0.048, z + 0.018], [DRUM + 0.026, y + 0.122, z + 0.036], 0.0065, 6), rod([DRUM + 0.029, y - 0.045, z + 0.020], [-0.046, -0.024, -0.200], 0.0070, 6),
  ]), MAT.frame, g);
  // The guard round the back of the sprocket and along the chain's top run, pierced as the real one's is.
  const R = 0.118;
  const arc = Array.from({ length: 9 }, (_, i): [number, number] => { const a = -0.35 + (i / 8) * (Math.PI / 2 + 0.75); return [-z + Math.cos(a) * R, y + Math.sin(a) * R]; });
  const guard = piercedSheet([...arc, [0.040, 0.058], [0.040, 0.030], [-z - 0.050, y + 0.074], [-z + 0.052, y + 0.052], [-z + 0.076, y - 0.040]],
    [0.110, 0.175, 0.240].map((u) => roundHole(u, 0.047 + ((u - 0.040) / (-z - 0.090)) * (y + 0.050), 0.0095, 8)), 0.004);
  const line: Vec3[] = [...arc.map(([u, v]): Vec3 => [0, v, -u]), [0, 0.058, -0.040]];
  const at: number[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [[, ay, az], [, by, bz]] = [line[i], line[i + 1]];
    at.push(-0.026, ay, az, 0.020, ay, az, -0.026, by, bz, -0.026, by, bz, 0.020, ay, az, 0.020, by, bz);
  }
  const band = new THREE.BufferGeometry();
  band.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  band.computeVertexNormals();
  put(merged([guard.rotateY(Math.PI / 2).translate(JUNIOR_CHAIN + 0.016, 0, 0), band.translate(JUNIOR_CHAIN, 0, 0)]), bothFaces(MAT.plastic), g);
  put(merged([rod([-0.390, y, z], [0.390, y, z], 0.0165, 12), new THREE.CylinderGeometry(0.030, 0.030, 0.022, 6).rotateZ(Math.PI / 2).translate(0.114, y, z)]), MAT.steel, g);
}

// Engine -----------------------------------------------------------------------

/** The tap, right under the tank's left edge; the carb over the barrel on the right, and the choke's plunger out from it to the left. */
export const JUNIOR_TAP_AT: readonly number[] = [0.096, 0.600, 0.036];
export const JUNIOR_CARB = { x: -0.086, y: 0.520, z: 0.026, plunger: { x: 0.052, y: 0.553, z: 0.086 } } as const;

/** The two-stroke: its black case with the clutch on the right and the pull start on the left, and its finned barrel lying forwards. */
export function buildJuniorEngine(root: THREE.Object3D, MAT: MatSet): THREE.Group {
  const engine = new THREE.Group();
  engine.name = 'engine';
  root.add(engine);
  put(merged([
    loftGeometry([{ z: 0.074, w: 0.110, y0: 0.330, y1: 0.500 }, { z: 0.050, w: 0.160, y0: 0.280, y1: 0.485 }, { z: -0.060, w: 0.196, y0: 0.254, y1: 0.468 }, { z: -0.105, w: 0.164, y0: 0.256, y1: 0.456 }, { z: -0.170, w: 0.150, y0: 0.268, y1: 0.430 }, { z: -0.232, w: 0.120, y0: 0.300, y1: 0.405 }], { exponent: 4.5, segments: 20 }),
    // On the right the clutch's round cover, with the case running back from it to the gearbox's nose.
    disc([[0.100, 0], [0.100, 0.018], [0.090, 0.032], [0.066, 0.038], [0.001, 0.038]], -1, -0.094, 0.372, -0.056, 24),
    cast([[-0.060, 0.272], [-0.200, 0.290], [-0.238, 0.320], [-0.238, 0.390], [-0.190, 0.426], [-0.060, 0.470]], -1, 0.078, 0.022),
    disc([[0.042, 0], [0.042, 0.030], [0.034, 0.034], [0.026, 0.034], [0.024, 0.018], [0.001, 0.018]], -1, -0.092, 0.362, -0.196, 14),
    cast([[0.040, 0.300], [-0.090, 0.275], [-0.100, 0.330], [-0.104, 0.430], [-0.060, 0.468], [0.044, 0.440]], 1, 0.080, 0.016),
  ]), MAT.frame, engine, 'crankcase');
  // The pull start on the left: its round cover, and over the back of that its handle, a bowed bar gripped by four fingers on a flat stem.
  const grip = new THREE.Shape([[-0.070, -0.014], [-0.040, -0.004], [0, 0], [0.040, -0.004], [0.070, -0.014], [0.070, 0.016], [0.040, 0.027], [0, 0.030], [-0.040, 0.027], [-0.070, 0.016]].map(([u, v]) => new THREE.Vector2(u, v)));
  const stem = new THREE.Shape([[-0.024, 0.004], [-0.016, -0.018], [-0.014, -0.050], [-0.022, -0.058], [0.022, -0.058], [0.014, -0.050], [0.016, -0.018], [0.024, 0.004]].map(([u, v]) => new THREE.Vector2(u, v)));
  const solid = (s: THREE.Shape, deep: number) => new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 1 }).translate(0, 0, -deep / 2).rotateY(Math.PI / 2);
  put(merged([
    disc([[0.102, 0], [0.102, 0.020], [0.094, 0.030], [0.062, 0.034], [0.060, 0.030], [0.001, 0.030]], 1, 0.098, 0.355, -0.060, 26),
    solid(grip, 0.024).translate(0.166, 0.488, -0.150), solid(stem, 0.012).translate(0.164, 0.490, -0.150),
    box(0.044, 0.022, 0.050, 0.140, 0.433, -0.146, 0.006), // the guide its cord runs up out of
    ...[-0.050, -0.030, 0.030, 0.050].map((d) => box(0.003, 0.016, 0.005, 0.1795, 0.497, -0.150 + d, 0.001)), // the ribs under your fingers
  ]), MAT.plastic, engine, 'recoilCover');
  put(merged([disc([[0.056, 0], [0.056, 0.0035], [0.050, 0.0035], [0.049, 0.001]], 1, 0.1275, 0.355, -0.060, 24), box(0.0020, 0.022, 0.096, 0.1290, 0.355, -0.060, 0.0005)]), MAT.alloy, engine);
  const on = (s: number, x: number, pts: readonly (readonly [number, number])[]): Vec3[] => pts.map(([z, y]) => [s * x, y, z]);
  const heads = [...on(1, 0.100, [[-0.150, 0.300], [0.028, 0.322], [0.026, 0.430]]), ...on(-1, 0.104, [[-0.200, 0.302], [-0.176, 0.418], [-0.120, 0.448]])];
  engine.add(bolts(heads, heads.map(([x]): Vec3 => [Math.sign(x), 0, 0]), MAT.alloy, { size: 0.0095, kind: 'hex', washer: false }));
  // The slotted oil plug, and the oil's pump on top of the case with its lines.
  put(merged([rod([-0.100, 0.370, -0.140], [-0.106, 0.370, -0.140], 0.0165, 12), box(0.060, 0.022, 0.044, -0.062, 0.436, -0.190, 0.004), rod([-0.062, 0.440, -0.190], [-0.062, 0.462, -0.190], 0.0110, 8), rod([-0.034, 0.438, -0.180], [-0.022, 0.440, -0.176], 0.0065, 8)]), MAT.engine, engine);
  partMark(engine, 'drainPlug', 0, 0.258, -0.050);
  partMark(engine, 'sump', 0, 0.268, 0.028);
  partMark(engine, 'engineMounts', 0.106, 0.300, -0.200);
  partMark(engine, 'beltCover', 0.134, 0.355, -0.060); // the flywheel's cover, on the left
  partMark(engine, 'driveBelt', 0.110, 0.355, -0.060);
  partMark(engine, 'clutchCover', -0.134, 0.372, -0.056);
  partMark(engine, 'clutchPlates', -0.108, 0.372, -0.056);

  // The barrel and its head, lying forwards and up a little: along them is the group's own y, and its -z is the top.
  const cyl = new THREE.Group();
  cyl.position.set(0, 0.424, 0.064);
  cyl.rotation.x = Math.PI / 2 - 0.17;
  engine.add(cyl);
  put(merged([box(0.104, 0.120, 0.112, 0, 0.056, 0, 0.012), finStack(Array.from({ length: 7 }, (_, i) => [0.010 + i * 0.0145, 0.146, 0.160] as const), 0.0045, 0.024)]), MAT.frame, cyl, 'cylinder').userData.keepFar = true; // or there is daylight where the engine is from far off
  put(merged([box(0.112, 0.034, 0.120, 0, 0.128, 0, 0.012), finStack([[0.114, 0.150, 0.164], [0.128, 0.150, 0.164], [0.142, 0.140, 0.152]], 0.0050, 0.026)]), MAT.frame, cyl, 'cylinderHead');
  const nuts = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]): Vec3 => [a * 0.046, 0.151, b * 0.050]);
  cyl.add(bolts(nuts, [0, 1, 0], MAT.chrome, { size: 0.013, kind: 'hex', washer: false }));
  partMark(cyl, 'engineTop', 0, 0.075, -0.086);
  partMark(cyl, 'piston', 0.074, 0.040, 0.020);
  partMark(cyl, 'headNuts', 0.046, 0.158, -0.050);
  // The plug in the middle of the head, its cap on it and the lead up to the coil under the tank.
  const [a, b]: [Vec3, Vec3] = [[0, 0.150, 0], [0, 0.182, -0.012]];
  put(merged([rod(a, b, 0.0110, 8), rod(b, [0.004, 0.192, -0.034], 0.0090, 6)]), MAT.rubber, cyl, 'plugCap');
  put(cableGeometry([[0.004, 0.192, -0.034], [0.012, 0.180, -0.090], [0.020, 0.110, -0.190]], 0.0036, { sag: 0.006, steps: 4, radial: 5 }), MAT.rubber, cyl);
  const seat = partMark(cyl, 'plugSeat', a[0], a[1], a[2]);
  seat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
  return engine;
}

/** The tap's cast body, screwed up against the tank with its hose's spout behind, and the round boss its lever turns on. */
export function juniorTapBody(): THREE.BufferGeometry {
  return merged([
    box(0.040, 0.030, 0.046, -0.006, 0.004, 0, 0.005), box(0.052, 0.008, 0.058, -0.010, 0.022, 0, 0.002),
    disc([[0.0175, 0], [0.0175, 0.008], [0.0140, 0.012], [0.001, 0.012]], 1, 0.013, 0, 0, 14), rod([-0.004, 0.002, -0.020], [-0.004, -0.004, -0.040], 0.0065, 8),
    ...[1, -1].map((s) => rod([0.014, 0.010 * s, 0.019 * s], [0.0175, 0.010 * s, 0.019 * s], 0.0045, 6)),
  ]);
}
/** The tap's little cast lever, bowed out and drawn in to a rounded end: it points forward from its boss, and is turned about x. */
export const juniorTapLever = (): THREE.BufferGeometry => merged([
  rod([-0.010, 0, 0], [0.007, 0, 0], 0.0105, 12), bentTube([[0.002, 0, -0.003], [0.008, 0, 0.016], [0.011, 0, 0.034], [0.007, 0, 0.056]], (t: number) => 0.0072 - 0.0012 * Math.sin(t * Math.PI), { bend: 0.02, steps: 3, radial: 7 }),
  new THREE.SphereGeometry(0.0078, 8, 6).translate(0.007, 0, 0.056),
]);

/** What feeds it: the carb over the barrel with its bowl, the rubber boot and the round air box behind it, the tap's hose, the choke's tube, the two cables down from the bars, and the oil's tank at the tail with its lines. */
export function addJuniorBay(root: THREE.Object3D, MAT: MatSet): void {
  const C = JUNIOR_CARB;
  const P = C.plunger;
  const along = (points: readonly (readonly number[])[], z: number, n: number) => strip(toCreasedNormals(lathe(points, n), 0.7).rotateX(-Math.PI / 2).translate(C.x, C.y - 0.022, z)); // turned about z, its height running back
  const carb = put(merged([
    box(0.052, 0.044, 0.062, C.x, C.y, C.z, 0.005), box(0.058, 0.010, 0.070, C.x, C.y - 0.026, C.z, 0.002), box(0.046, 0.034, 0.054, C.x, C.y - 0.046, C.z, 0.008),
    rod([C.x, C.y + 0.018, C.z + 0.004], [C.x, C.y + 0.056, C.z + 0.004], 0.0165, 12), rod([C.x, C.y + 0.054, C.z + 0.004], [C.x, C.y + 0.064, C.z + 0.004], 0.0200, 10),
    // the flange with its two bolts and the stub down on to the barrel
    box(0.066, 0.046, 0.010, C.x, C.y - 0.002, C.z + 0.040, 0.002), rod([C.x, C.y - 0.002, C.z + 0.040], [C.x + 0.048, C.y - 0.032, C.z + 0.096], 0.0190, 10),
    ...[1, -1].map((s) => rod([C.x - 0.022, C.y + s * 0.016, C.z + 0.044], [C.x - 0.022, C.y + s * 0.016, C.z + 0.053], 0.0075, 6)),
    rod([C.x + 0.026, C.y - 0.012, C.z + 0.048], [C.x + 0.036, C.y - 0.011, C.z + 0.0385], 0.0068, 6), // the union the oil comes in by
    rod([C.x - 0.026, C.y + 0.006, C.z + 0.002], [C.x - 0.031, C.y + 0.006, C.z + 0.002], 0.0065, 8), rod([C.x - 0.026, C.y - 0.002, C.z + 0.020], [C.x - 0.031, C.y - 0.002, C.z + 0.020], 0.0070, 8), // the idle and the air screws
    // the choke's barrel out of its left side, with the hex its plunger screws in by
    rod([C.x + 0.020, C.y + 0.006, C.z + 0.010], [C.x + 0.052, P.y, P.z], 0.0100, 8), rod([C.x + 0.052, P.y, P.z], [P.x - 0.012, P.y, P.z], 0.0105, 10), rod([P.x - 0.014, P.y, P.z], [P.x + 0.004, P.y, P.z], 0.0155, 6),
  ]), MAT.engine, root, 'carb');
  partMark(carb, 'floatBowl', C.x, C.y - 0.064, C.z);
  put(along([[0.025, 0], [0.029, 0.003], [0.030, 0.026], [0.050, 0.050]], C.z - 0.028, 18), bothFaces(MAT.rubber), root, 'intakeBoot');
  put(along([[0.050, 0], [0.056, 0.004], [0.056, 0.030], [0.059, 0.032], [0.059, 0.042], [0.055, 0.046], [0.055, 0.082], [0.046, 0.088], [0.001, 0.088]], C.z - 0.076, 20), MAT.plastic, root, 'airbox');
  const [tx, ty, tz] = JUNIOR_TAP_AT;
  const { hose, clamps } = hoseGeometry([[tx - 0.004, ty - 0.004, tz - 0.038], [tx - 0.012, ty - 0.046, tz - 0.054], [0.020, 0.540, -0.004], [C.x + 0.026, C.y + 0.004, C.z]], 0.0068, { clamps: true });
  put(hose, MAT.rubber, root, 'fuelHose');
  if (clamps) put(clamps, MAT.steel, root);
  put(cableGeometry([[-0.028, 0.862, 0.470], [-0.066, 0.760, 0.400], [-0.092, 0.665, 0.215], [-0.098, 0.630, 0.090], [C.x, C.y + 0.062, C.z + 0.004]], 0.0042, { sag: 0, steps: 5, radial: 5 }), MAT.rubber, root, 'throttleCableLower');
  put(merged([box(0.018, 0.030, 0.074, 0.094, 0.524, 0.140, 0.004), rod([0.094, 0.524, 0.176], [0.094, 0.528, 0.200], 0.0070, 8)]), MAT.plastic, root); // the box the brake's cable is joined in, with its cover's screws
  put(cableGeometry([[0.028, 0.862, 0.470], [0.066, 0.740, 0.400], [0.099, 0.620, 0.290], [0.094, 0.530, 0.208], [0.094, 0.524, 0.140], [0.076, 0.476, -0.110], [0.020, 0.470, -0.300], [DRUM + 0.030, 0.426, -0.584]], 0.0042, { sag: 0.004, steps: 5, radial: 5 }), MAT.rubber, root, 'brakeCableLower');
  // The oil's tank, a yellowed plastic one under the deck on the right, with its black cap, its line to the pump and the pump's round the inside of the air box to the inlet.
  put(merged([
    loftGeometry([{ z: -0.700, w: 0.070, y0: 0.500, y1: 0.572, x: -0.062 }, { z: -0.690, w: 0.092, y0: 0.488, y1: 0.584, x: -0.062 }, { z: -0.540, w: 0.092, y0: 0.488, y1: 0.584, x: -0.062 }, { z: -0.528, w: 0.070, y0: 0.500, y1: 0.572, x: -0.062 }], { exponent: 5, segments: 16 }),
    cableGeometry([[-0.062, 0.504, -0.535], [-0.066, 0.470, -0.440], [-0.072, 0.476, -0.270], [-0.062, 0.460, -0.190]], 0.0046, { sag: 0.004, steps: 5, radial: 5 }),
    cableGeometry([[-0.024, 0.440, -0.177], [-0.010, 0.472, -0.130], [-0.006, 0.488, -0.060], [-0.012, 0.498, 0.010], [-0.030, 0.506, 0.046], [-0.050, 0.509, 0.0645]], 0.0040, { sag: 0, steps: 5, radial: 5 }),
    cableGeometry([[0, 0.870, 0.150], [0.004, 0.925, 0.190], [0.010, 0.955, 0.290], [0.012, 0.900, 0.390], [0.010, 0.800, 0.450]], 0.0050, { sag: 0, steps: 5, radial: 6 }), // the cap's breather, looped up to the column
  ]), paletteMaterial('plastic', { colour: 0xd3a563 }), root, 'oilLines');
  put(rod([-0.062, 0.580, -0.650], [-0.062, 0.602, -0.650], 0.0240, 12), MAT.plastic, root);
}

/** The pipe out of the barrel's underside, forwards and up on the left over the pull start, and back to the black silencer under the seat. Returns its tip. */
export function addJuniorExhaust(engine: THREE.Object3D, MAT: MatSet): THREE.Vector3 {
  const [x, y, z] = [0.118, 0.558, -0.452];
  const half = 0.150;
  put(merged([
    bentTube([[0.030, 0.390, 0.128], [0.052, 0.290, 0.140], [0.126, 0.252, 0.124], [0.146, 0.300, 0.112], [0.142, 0.470, 0.092], [0.130, 0.502, 0.010], [0.128, 0.506, -0.150], [x + 0.004, y - 0.010, z + half + 0.004]], 0.0190, { bend: 0.052, steps: 4, radial: 9 }),
    rod([0.146, 0.300, 0.112], [0.144, 0.390, 0.102], 0.0235, 10), // the fatter sleeve on its way up
  ]), MAT.plastic, engine);
  const can = put(strip(toCreasedNormals(lathe([[0.016, -half - 0.004], [0.044, -half + 0.004], [0.052, -half + 0.014], [0.052, half - 0.014], [0.044, half - 0.004], [0.018, half + 0.004]], 18), 0.7).rotateX(Math.PI / 2)), MAT.plastic, engine, 'silencer');
  can.position.set(x, y, z);
  partMark(can, 'exhaustJoint', 0, 0, half);
  const tip = put(lathe([[0.024, 0], [0.024, 0.072], [0.020, 0.072], [0.020, 0.020]], 14).rotateX(-Math.PI / 2), bothFaces(MAT.plastic), engine);
  tip.position.set(x, y, z - half);
  const baffle = put(new THREE.RingGeometry(0.008, 0.0205, 14).rotateY(Math.PI), MAT.steel, engine, 'silencerBaffle');
  baffle.position.set(x, y, z - half - 0.046);
  put(new THREE.CircleGeometry(0.0205, 12).rotateY(Math.PI), MAT.hole, engine).position.set(x, y, z - half - 0.036);
  return new THREE.Vector3(x, y + 0.003, z - half - 0.080);
}

// Feet and wheels --------------------------------------------------------------

/** Where a driver's boot goes on the left footrest: the top of its rubber. */
export const JUNIOR_FOOT: readonly [number, number, number] = [0.290, 0.358, -0.060];

/** The round rubber footrests, ribbed, and the bent wire on the right that keeps a boot off the clutch's cover. */
export function addJuniorFeet(root: THREE.Object3D, MAT: MatSet): void {
  const peg = merged([
    disc([[0.012, 0], [0.0265, 0.001], [0.0265, 0.010], [0.0230, 0.012], [0.0230, 0.086], [0.0280, 0.088], [0.0280, 0.104], [0.0200, 0.109], [0.001, 0.109]], 1, -0.054, 0, 0, 16),
    ...[0.018, 0.028, 0.038, 0.048, 0.058, 0.068, 0.078].map((d) => disc([[0.0225, 0], [0.0265, 0.002], [0.0265, 0.005], [0.0225, 0.007]], 1, -0.054 + d, 0, 0, 14)),
  ]);
  const mirror = peg.clone().rotateY(Math.PI);
  for (const s of [1, -1]) put(s > 0 ? peg : mirror, MAT.rubber, root, s > 0 ? 'pegLeft' : 'pegRight').position.set(s * 0.290, 0.330, -0.060);
  put(bentTube([[-0.146, 0.204, -0.072], [-0.164, 0.290, -0.092], [-0.164, 0.436, -0.108], [-0.164, 0.436, -0.152], [-0.164, 0.290, -0.140], [-0.124, 0.182, -0.200]], 0.0060, { bend: 0.024, steps: 3, radial: 6 }), MAT.frame, root);
}

/** How far out from a wheel's middle its flat face is. */
const rimFace = (width: number): number => width * 0.075;
/** How far out its nuts stand, for what works on them and what is fitted over them. */
export const juniorHubOut = (width: number, front: boolean): number => rimFace(width) + (front ? 0.052 : 0.036);

/** One pressed steel wheel, set deep in its lip, with three nuts and the valve: a ribbed black cap over the front hubs, and a hub nut on the axle's ends. */
export function juniorRim(rimR: number, width: number, side: number, front: boolean): { rim: THREE.BufferGeometry; dark: THREE.BufferGeometry; nuts: THREE.BufferGeometry } {
  const h = width / 2;
  const f = rimFace(width);
  const rim = strip(toCreasedNormals(lathe([
    [rimR + 0.012, -h * 0.82], [rimR - 0.012, -h * 0.72], [rimR - 0.026, f - 0.010], [0.026, f - 0.010], [0.026, f + 0.004], [0.050, f + 0.004], [0.054, f], [rimR - 0.046, f], [rimR - 0.030, f + 0.012],
    [rimR - 0.022, h * 0.50], [rimR - 0.010, h * 0.60], [rimR - 0.006, h * 0.80], [rimR + 0.006, h * 0.90], [rimR + 0.013, h * 0.86], [rimR + 0.012, h * 0.76],
  ], 24), 0.5));
  const dark: THREE.BufferGeometry[] = [];
  const nuts: THREE.BufferGeometry[] = [];
  if (front) {
    dark.push(lathe([[0.040, f + 0.003], [0.040, f + 0.012], [0.032, f + 0.016], [0.030, f + 0.050], [0.024, f + 0.055], [0.001, f + 0.055]], 14));
    for (let i = 0; i < 7; i++) dark.push(new THREE.BoxGeometry(0.008, 0.036, 0.006).translate(0.032, f + 0.033, 0).rotateY((i / 7) * Math.PI * 2));
  } else {
    dark.push(lathe([[0.027, f - 0.004], [0.001, f - 0.004]], 12));
    nuts.push(lathe([[0.030, f - 0.003], [0.030, f + 0.006], [0.021, f + 0.008], [0.001, f + 0.008]], 12), lathe([[0.017, f + 0.006], [0.017, f + 0.024], [0.010, f + 0.024], [0.010, f + 0.036], [0.001, f + 0.037]], 6));
  }
  for (let i = 0; i < 3; i++) nuts.push(new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 6).translate(0.070, f + 0.006, 0).rotateY((i / 3) * Math.PI * 2 + 0.5));
  dark.push(new THREE.CylinderGeometry(0.0055, 0.0065, 0.030, 6).translate(rimR - 0.052, f + 0.014, 0).rotateY(1.6)); // the valve
  const out = { rim, dark: merged(dark), nuts: merged(nuts) };
  for (const g of Object.values(out)) g.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  return out;
}
