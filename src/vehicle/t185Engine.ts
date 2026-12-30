import * as THREE from 'three';
import { bentTube, rod, sweepGeometry } from './quadGeometry.ts';
import { box, cast, merged, put } from './quadPieces.ts';
import { hexBolt, plate, rib, turned } from './barPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { finStack, piercedSheet } from './detail/sports.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import { CHOKE_KNOB, CHOKE_MARK } from './tz65Detail.ts';
import { chokeSymbol } from './hornetDetail.ts';
import { domed } from './ploverEngine.ts';
import { markBelow, partMark } from './partMarks.ts';
import { stuck, type T185Sheet } from './t185Panels.ts';
import { T185_CARB, T185_CHAIN, T185_ENGINE, T185_EXHAUST, T185_PULL, T185_TAP } from './t185Body.ts';

// The old three-wheeler's engine (#2341), off close photos of a real one: an upright single leaning a little forward, thinner fins below and broad ones round the
// head, a polished cover on the head's left, the pull starter's round silver drum low on the left with its black T handle over it, the clutch's cover on the right
// with a round black one on it, the carb behind with its choke pulled out to the left, and the exhaust round the right behind a pierced shield.

const E = T185_ENGINE;
type Flat = readonly (readonly [number, number])[];
/** Points round a cover, for its screws. */
const round = (n: number, r: number, turn = 0): [number, number][] => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2 + turn) * r, Math.cos((i / n) * Math.PI * 2 + turn) * r]);

function addCases(root: THREE.Object3D, MAT: MatSet, sheet: T185Sheet): void {
  const h = E.half;
  put(merged([
    cast(E.case, 1, -0.004, h + 0.004), cast(E.case, -1, -0.004, h + 0.004), plate(E.case.map(([z, y]): [number, number] => [-(z + 0.026) * 1.012 + 0.026, 0.348 + (y - 0.348) * 1.016]), -0.0015, 0.0030, 0.0006).rotateY(Math.PI / 2), // the two halves, and the joint standing proud between them
    turned([h - 0.004, T185_CHAIN.front.y, T185_CHAIN.front.z + 0.012], [1, T185_CHAIN.front.y, T185_CHAIN.front.z + 0.012], [[0.0260, 0], [0.0240, 0.020], [0.0130, 0.022], [0.0130, 0.064], [0.0001, 0.066]], 12), // the chain sprocket's shaft
    box(0.112, 0.020, 0.150, 0, 0.452, E.barrel.z, 0.006),
  ]), MAT.engine, root, 'crankcase');
  put(merged([
    cast(E.gearbox, 1, h - 0.004, 0.030), turned([h + 0.031, 0.306, -0.126], [1, 0.306, -0.126], [[0.0230, 0], [0.0230, 0.008], [0.0190, 0.010], [0.0001, 0.010]], 14),
  ]), MAT.alloy, root);
  // The pull starter: a flange screwed to the case, the drum out of it, and a face let in within its rim. The cord comes up out of its top to the handle.
  const { x, y, z, r } = E.recoil;
  const drum = put(merged([
    turned([h - 0.004, y, z], [1, y, z], [[0.0001, 0], [0.0880, 0], [0.0880, 0.036], [0.0840, 0.040], [r + 0.004, 0.042], [r, 0.046], [r, x - h - 0.010], [r - 0.006, x - h + 0.002], [r - 0.012, x - h + 0.004], [r - 0.017, x - h + 0.001], [r - 0.019, x - h - 0.003], [0.0001, x - h - 0.003]], 18),
    ...round(5, 0.0800, 0.35).map(([dy, dz]) => turned([h + 0.034, y + dy, z + dz], [1, y + dy, z + dz], [[0.0095, 0], [0.0095, 0.004], [0.0001, 0.004]], 6)), box(0.030, 0.024, 0.030, 0.150, y + r + 0.004, z - 0.010, 0.006),
  ]), MAT.alloy, root, 'recoilStarter');
  drum.updateMatrixWorld(true);
  // Its face is a bright plate with the maker's name between two black lines.
  put(turned([x - 0.0085, y, z], [1, y, z], [[r - 0.0215, 0], [r - 0.0215, 0.0012], [0.0001, 0.0012]], 22), MAT.chrome, drum, 'recoilPlate');
  const lines = [1, -1].map((s) => rib(0.0008, 0.0036, 0.080, x - 0.0070, y + s * 0.0150, z));
  put(merged(lines), MAT.plastic, drum);
  put(stuck(sheet.drum, 0.080, drum, [0.4, y, z], [-1, 0, 0], [0, 0, -1], [1, 1]), sheet.material, drum, 'recoilName').userData.wearNookMax = 0.12;
  const [px, py, pz] = T185_PULL;
  put(merged([
    box(0.024, 0.027, 0.112, 0, 0, 0, 0.007), box(0.022, 0.020, 0.030, 0, -0.018, 0, 0.005), ...[-0.036, -0.022, 0.022, 0.036].map((k) => rib(0.0256, 0.0060, 0.0040, 0, 0.004, k)),
  ]), MAT.plastic, root, 'recoilHandle').position.set(px, py, pz);
  put(rod([px - 0.004, y + r, z - 0.010], [px, py - 0.020, pz], 0.0026, 6), MAT.rubber, root);
  // The clutch's cover, the big silver casting on the right, and the black round one on it that comes off with it; the plates are behind it.
  const C = E.clutch;
  const outline: Flat = [[0.100, 0.430], [0.051, 0.449], [-0.013, 0.455], [-0.089, 0.459], [-0.112, 0.442], [-0.150, 0.396], [-0.161, 0.348], [-0.136, 0.281], [-0.060, 0.254], [0.055, 0.255], [0.108, 0.300], [0.122, 0.360]];
  const cover = put(merged([
    cast(outline, -1, h - 0.004, 0.050), turned([-h - 0.051, C.y + 0.006, C.z - 0.040], [-1, C.y + 0.006, C.z - 0.040], [[0.0460, 0], [0.0440, 0.008], [0.0380, 0.011], [0.0001, 0.012]], 20),
  ]), MAT.alloy, root, 'clutchCover');
  const cap = E.cover;
  put(turned([-h - 0.040, cap.y, cap.z], [-1, cap.y, cap.z], [[cap.r, 0], [cap.r, 0.036], [cap.r - 0.004, 0.043], [cap.r - 0.014, 0.047], [cap.r - 0.017, 0.044], [0.0001, 0.044]], 20), MAT.plastic, cover, 'clutchCap');
  partMark(root, 'clutchPlates', -0.090, C.y, C.z);
  put(merged([
    ...([[0.092, 0.418], [0.000, 0.437], [-0.094, 0.437], [-0.141, 0.352], [-0.118, 0.294], [-0.030, 0.273], [0.088, 0.302]] as const).map(([a, b]) => hexBolt([-h - 0.051, b, a], [-h - 0.0590, b, a], 0.0062)),
    ...round(3, 0.0560, 0.5).map(([a, b]) => hexBolt([-h - 0.080, cap.y + a, cap.z + b], [-h - 0.0900, cap.y + a, cap.z + b], 0.0056)),
    ...([[-0.072, 0.440], [-0.146, 0.410], [-0.178, 0.300], [-0.090, 0.281]] as const).map(([a, b]) => hexBolt([h + 0.031, b, a], [h + 0.0390, b, a], 0.0058)),
    ...round(5, 0.0800, 0.35).map(([dy, dz]) => hexBolt([h + 0.034, y + dy, z + dz], [h + 0.0440, y + dy, z + dz], 0.0056)),
  ]), MAT.chrome, cover).userData.farOff = true;
  partMark(root, 'sump', 0, 0.236, 0.000);
  partMark(root, 'engineMounts', 0.028, 0.368, 0.172);
}

/** The cam cover's outline in [z, y] of the barrel: square at the foot and round over the top. */
const CAM: Flat = [[0.036, 0.098], [0.044, 0.106], [0.047, 0.140], ...Array.from({ length: 7 }, (_, i): [number, number] => [Math.cos((i / 6) * Math.PI) * 0.045, 0.150 + Math.sin((i / 6) * Math.PI) * 0.038]), [-0.047, 0.140], [-0.044, 0.106], [-0.036, 0.098]];

function addBarrel(root: THREE.Object3D, MAT: MatSet): void {
  const B = E.barrel;
  const barrel = new THREE.Group();
  barrel.position.set(0, B.y, B.z);
  barrel.rotation.x = B.lean;
  root.add(barrel);
  const low = Array.from({ length: 6 }, (_, i): [number, number, number] => [0.014 + i * 0.0150, 0.120, 0.138]);
  const high = Array.from({ length: 6 }, (_, i): [number, number, number] => [0.112 + i * 0.0125, 0.138 - Math.max(0, i - 3) * 0.008, 0.168 - Math.max(0, i - 3) * 0.012]);
  put(merged([
    turned([0, -0.004, 0], [0, 1, 0], [[0.0480, 0], [0.0460, 0.108]], 14), box(0.100, 0.066, 0.120, 0, 0.142, 0, 0.010), finStack(low, 0.0036, 0.034), finStack(high, 0.0036, 0.030),
    turned([-0.012, 0.150, 0.050], [-0.012, 0.150, 1], [[0.0250, 0], [0.0240, 0.044], [0.0001, 0.044]], 12), box(0.056, 0.050, 0.050, 0, 0.142, -0.080, 0.008), // the ports, ahead and behind
    ...[1, -1].map((s) => rib(0.0060, 0.196, 0.0150, s * 0.052, 0.096, 0.052)),
  ]), MAT.engine, barrel);
  // The cam's drive under its long polished cover on the left, the caps over the valves, and the top's nuts.
  put(merged([
    domed(CAM, [0, 0.142], 1, [[1, 0.050], [1, 0.080], [0.95, 0.0885], [0.82, 0.0935], [0.56, 0.0965], [0.001, 0.0975]]), ...[1, -1].map((s) => turned([0, 0.158, s * 0.050], [0, 0.182, s * 0.0900], [[0.0240, 0], [0.0240, 0.026], [0.0210, 0.030], [0.0001, 0.031]], 14)),
  ]), MAT.alloy, barrel);
  put(merged([
    ...[1, -1].flatMap((s) => [1, -1].map((k) => hexBolt([s * 0.040, 0.176, k * 0.036], [s * 0.040, 0.190, k * 0.036], 0.0085))), ...[1, -1].map((s) => hexBolt([0.078, 0.112, s * 0.036], [0.0900, 0.112, s * 0.036], 0.0062)),
    ...[1, -1].map((s) => hexBolt([0, 0.1710 + s * 0.0, s * 0.0760], [0, 0.1900, s * 0.1080], 0.0090)),
  ]), MAT.chrome, barrel);
  const seat = new THREE.Object3D(); // where the plug sits, +y out along it (workshop/handJob.ts, #1458)
  seat.name = 'plugSeat';
  seat.position.set(0.060, 0.124, -0.052);
  seat.rotation.set(-0.45, 0, -1.15);
  barrel.add(seat);
  const cap = put(merged([turned([0, 0.004, 0], [0, 1, 0], [[0.0085, 0], [0.0105, 0.004], [0.0105, 0.030], [0.0080, 0.034], [0.0080, 0.044], [0.0001, 0.046]], 10)]), MAT.plastic, barrel, 'plugCap');
  cap.position.copy(seat.position);
  cap.rotation.copy(seat.rotation);
  const tip = new THREE.Vector3(0, 0.046, 0).applyEuler(seat.rotation).add(seat.position);
  put(cableGeometry([[tip.x, tip.y, tip.z], [tip.x + 0.004, tip.y + 0.020, tip.z - 0.022], [0.046, 0.224, -0.080]], 0.0034, { sag: 0, steps: 5, radial: 5 }), MAT.rubber, barrel);
  partMark(barrel, 'cylinder', 0, 0.060, 0);
  partMark(barrel, 'headNuts', 0.040, 0.186, 0.036);
  partMark(barrel, 'piston', 0, 0.040, 0.070);
}

function addCarb(root: THREE.Object3D, MAT: MatSet): void {
  const { x, y, z, r, airbox: A } = T185_CARB;
  const carb = put(merged([
    turned([x, y, z + 0.036], [x, y, -1], [[r - 0.002, 0], [r + 0.003, 0.004], [r + 0.003, 0.010], [r, 0.012], [r, 0.058], [r + 0.003, 0.060], [r + 0.003, 0.068], [0.0001, 0.068]], 10),
    box(0.044, 0.020, 0.046, x, y - 0.024, z, 0.004), turned([x, y + 0.010, z], [x, 1, z], [[0.0190, 0], [0.0190, 0.030], [0.0215, 0.031], [0.0215, 0.044], [0.0080, 0.048], [0.0080, 0.058], [0.0001, 0.059]], 10),
    turned([x + r - 0.004, y, z], [1, y, z], [[0.0120, 0], [0.0120, 0.018], [0.0145, 0.019], [0.0145, 0.026], [0.0001, 0.027]], 8),
    box(0.040, 0.026, 0.042, x, y - 0.042, z, 0.006),
  ]), MAT.engine, root, 'carb');
  markBelow(carb, 'floatBowl');
  put(merged([rod([x, y, 0.034], [x, y, z + 0.030], r + 0.004, 14), rod([x, y, z - 0.028], [A.x * 0.5, A.y + 0.004, A.z + A.d / 2 - 0.004], r + 0.005, 14)]), MAT.rubber, root, 'intakeBoot');
  put(merged([box(A.w, A.h, A.d, A.x, A.y, A.z, 0.012), box(A.w + 0.006, 0.010, A.d + 0.006, A.x, A.y + A.h / 2 - 0.016, A.z, 0.003), rib(0.012, 0.030, 0.010, A.x + 0.030, A.y - A.h / 2 - 0.010, A.z + 0.030)]), MAT.plastic, root, 'airbox');
  partMark(root, 'airFilter', A.x, A.y + 0.030, A.z);
  // The choke: a plunger pulled out of the carb's left, in a mount whose +y is towards the carb, so the game's pulling down is pulling out.
  const mount = new THREE.Group();
  mount.userData.keep = true;
  mount.position.set(x + r + 0.022, y, z);
  mount.rotation.z = Math.PI / 2;
  root.add(mount);
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.userData.baseY = 0;
  choke.userData.travel = 0.09;
  mount.add(choke);
  put(rod([0, -0.024, 0], [0, 0.050, 0], 0.0036, 8), MAT.chrome, choke);
  put(turned([0, -0.018, 0], [0, -1, 0], [[0.0001, 0], [0.0125, 0.003], [0.0135, 0.007], [0.0135, 0.015], [0.0115, 0.018], [0.0001, 0.0185]], 14), CHOKE_KNOB, choke, 'chokeKnob');
  const symbol = chokeSymbol(CHOKE_MARK);
  symbol.rotation.x = Math.PI / 2;
  symbol.position.set(0, -0.0372, 0);
  symbol.scale.setScalar(0.62);
  choke.add(symbol);
  // The tap under the tank's left edge, its lever turned by the game, and the hose from its foot to the bowl.
  const [tx, ty, tz] = T185_TAP;
  put(merged([
    turned([tx, ty + 0.036, tz], [tx, -1, tz], [[0.0090, 0], [0.0090, 0.018], [0.0145, 0.019], [0.0145, 0.026], [0.0110, 0.027], [0.0110, 0.052], [0.0050, 0.054], [0.0050, 0.072], [0.0001, 0.072]], 8), turned([tx, ty - 0.002, tz], [1, ty - 0.002, tz], [[0.0135, 0], [0.0135, 0.018], [0.0001, 0.018]], 12),
  ]), MAT.engine, root, 'fuelTapBody');
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  tap.position.set(tx + 0.0180, ty - 0.002, tz);
  root.add(tap);
  put(merged([rod([-0.002, 0, 0], [0.0070, 0, 0], 0.0115, 14), plate([[-0.0055, 0.006], [0.0055, 0.006], [0.0070, -0.0300], [0.0040, -0.0360], [-0.0040, -0.0360], [-0.0070, -0.0300]], 0.0030, 0.0055, 0.0012).rotateY(Math.PI / 2).rotateX(-Math.PI / 2)]), MAT.steel, tap);
  const hose = hoseGeometry([[tx, ty - 0.030, tz], [tx - 0.006, ty - 0.062, tz - 0.012], [0.052, 0.548, z + 0.020], [0.018, y - 0.040, z + 0.004]], 0.0048, { sag: 0, steps: 4, radial: 5 });
  put(hose.hose, MAT.rubber, root, 'fuelHose');
  put(hose.clamps, MAT.steel, root).userData.farOff = true;
}

function addExhaust(root: THREE.Object3D, MAT: MatSet): void {
  const X = T185_EXHAUST;
  const line = new THREE.CatmullRomCurve3(X.path.map((p) => new THREE.Vector3(...p)), false, 'centripetal').getPoints(15);
  put(sweepGeometry(line, X.r, { radial: 8 }), MAT.exhaust, root, 'header');
  const [f, n] = [X.path[0], X.path[1]];
  put(merged([turned(f, n, [[0.0001, -0.010], [0.0325, -0.010], [0.0325, -0.002], [0.0220, 0.000], [0.0220, 0.006], [0.0001, 0.006]], 14), ...[1, -1].map((s) => hexBolt([f[0] + s * 0.0225, f[1], f[2] - 0.004], [f[0] + s * 0.0225, f[1] - 0.003, f[2] + 0.012], 0.0060))]), MAT.steel, root, 'exhaustFlange');
  const [a, b] = [new THREE.Vector3(...X.can.from), new THREE.Vector3(...X.can.to)];
  const dir = b.clone().sub(a);
  const long = dir.length();
  dir.normalize();
  const can = new THREE.Group();
  can.position.copy(a);
  can.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  root.add(can);
  const r = X.can.r;
  // The can, seamed at each end, and the spark arrester's short nose on its back with a hole in the middle.
  put(merged([turned([0, 0, 0], [0, 1, 0], [[X.r + 0.002, -0.030], [X.r + 0.002, 0], [r - 0.006, 0.016], [r, 0.018], [r + 0.002, 0.022], [r, 0.026], [r, long - 0.026], [r + 0.002, long - 0.022], [r, long - 0.018], [r - 0.008, long - 0.014], [0.0300, long - 0.012], [0.0280, long + 0.020], [0.0170, long + 0.022], [0.0160, long + 0.004]], 14)]), MAT.exhaust, can, 'silencer');
  partMark(can, 'exhaustJoint', 0, -0.020, 0); // where the pipe slides into the can under its clamp (#1463)
  put(new THREE.CircleGeometry(0.0168, 12).rotateX(-Math.PI / 2).translate(0, long + 0.008, 0), MAT.hole, can, 'silencerBaffle'); // named: kept apart, off with the can (#1615)
  // The shield round the pipe where it passes your leg: a black sheet with a row of slots, on two clips.
  const shield: Flat = [[0.110, 0.470], [0.122, 0.492], [0.112, 0.520], [0.060, 0.532], [-0.040, 0.546], [-0.104, 0.545], [-0.128, 0.524], [-0.118, 0.496], [-0.060, 0.480], [0.050, 0.466]];
  const slots = Array.from({ length: 8 }, (_, i): [number, number][] => { const [z, y] = [0.082 - i * 0.0250, 0.4970 + i * 0.0030]; return [[z - 0.0045, y - 0.0130], [z + 0.0045, y - 0.0130], [z + 0.0105, y + 0.0130], [z + 0.0015, y + 0.0130]]; });
  const sheet = piercedSheet(shield, slots, 0.0030);
  const at = sheet.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) - (((at.getY(i) - 0.507) / 0.035) ** 2) * 0.0100); // rolled a little round the pipe
  sheet.computeVertexNormals();
  put(merged([
    sheet.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0.06, 0, 1).normalize(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0.06).normalize()).setPosition(-0.1815, 0, 0)),
    ...([[0.070, 0.496], [-0.070, 0.510]] as const).map(([z, y]) => rib(0.0140, 0.0050, 0.0060, -0.1720 + z * 0.06, y + 0.026, z)),
  ]), MAT.frame, root, 'heatShield');
  // The strap the can hangs from, off the seat's rail.
  put(merged([rib(0.0040, 0.070, 0.022, X.can.to[0] + 0.012, 0.572, -0.440), rod([-0.082, 0.598, -0.440], [-0.100, 0.598, -0.440], 0.0060, 7), turned([X.can.from[0], X.can.from[1], X.can.from[2] + 0.020], a.clone().addScaledVector(dir, 1), [[X.r + 0.006, 0], [X.r + 0.006, 0.014], [X.r, 0.014]], 8)]), MAT.steel, root);
  const tip = new THREE.Object3D();
  tip.name = 'exhaustTip';
  tip.position.copy(b).addScaledVector(dir, 0.026);
  root.add(tip);
}

/** The engine in the open with everything on it that is worked by hand or taken off for a job. */
export function addT185Engine(root: THREE.Object3D, MAT: MatSet, sheet: T185Sheet): void {
  addCases(root, MAT, sheet);
  addBarrel(root, MAT);
  addCarb(root, MAT);
  addExhaust(root, MAT);
  // The breather from the crankcase up behind the barrel to the air box.
  put(bentTube([[-0.030, 0.436, -0.044], [-0.034, 0.500, -0.090], [-0.030, 0.540, -0.128], [-0.020, 0.548, -0.140]] satisfies Vec3[], 0.0060, { bend: 0.03, steps: 3, radial: 7 }), MAT.rubber, root);
}
