import * as THREE from 'three';
import { bentTube, mergeStatic, rod } from './quadGeometry.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { box, merged, put } from './quadPieces.ts';
import { plate, rib, roundedOutline, turned } from './barPieces.ts';
import { markBattery, partMark } from './partMarks.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { MOWER_ENGINE } from './mowerBody.ts';
import { stickers, type MowerSheet } from './mowerPanels.ts';
import { stuck } from './t185Panels.ts';

// The mower's engine (#2342), off photos of real ones with their bonnets up: a single lying on its side with its head to the front and its shaft upright, under a
// black cowl with the pull start on it, the air cleaner on its left, the starter and the dipstick on its right and the silencer low at the front on the left. The
// tank and the battery stand behind it in the tower. Most of it is out of sight until a job by hand draws it through the bonnet (workshop/handJobHost.ts).
// Heights are off the ground (MOWER_STOOD).

/** An upright moulding off its outline seen from over it, [x, z], from `y0` to `y1`. */
const upright = (outline: readonly (readonly [number, number])[], y0: number, y1: number, edge: number): THREE.BufferGeometry => plate(outline.map(([x, z]): [number, number] => [x, -z]), y0, y1 - y0, edge).rotateX(-Math.PI / 2);

/** The parts a job finds by name, in a group of their own about the head: the barrel, the head, the plug and its cap, and where the rest are. */
function addBarrel(root: THREE.Object3D, MAT: MatSet): void {
  const y = MOWER_ENGINE.barrelY;
  const cyl = new THREE.Group();
  cyl.userData.keep = true; // its parts keep their names, unmerged (mowerModel.ts)
  cyl.position.set(0, y, 0.585);
  root.add(cyl);
  const fins = (n: number, z0: number, step: number, w: number): THREE.BufferGeometry[] => Array.from({ length: n }, (_, i) => rib(w, w, 0.004, 0, 0, z0 + i * step));
  put(merged([rod([0, 0, -0.170], [0, 0, -0.022], 0.0480, 14), ...fins(6, -0.140, 0.020, 0.128)]), MAT.engineDark, cyl, 'cylinder').userData.named = true;
  put(merged([box(0.124, 0.124, 0.030, 0, 0, -0.006, 0.006), ...[-0.045, -0.015, 0.015, 0.045].map((x) => rib(0.005, 0.112, 0.026, x, 0, 0.020))]), MAT.engine, cyl, 'cylinderHead').userData.named = true;
  const along = new THREE.Vector3(0, 0.5, 1).normalize();
  const seat = new THREE.Object3D(); // where the plug sits on the head's face, +y out along it (workshop/handJob.ts)
  seat.name = 'plugSeat';
  seat.position.set(0, 0.020, 0.030);
  seat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
  cyl.add(seat);
  const mark = (name: string, x: number, up: number, z: number): THREE.Object3D => partMark(cyl, name, x, up - y, z - 0.585);
  partMark(mark('carb', 0.106, 0.476, 0.395), 'floatBowl', 0, -0.030, 0);
  mark('airFilter', 0.112, 0.600, 0.470);
  mark('intakeBoot', 0.062, 0.496, 0.415);
  mark('throttleCable', 0.112, 0.508, 0.352);
  mark('beltCover', 0, 0.347, 0.330); // the drive belt's pulley under the engine, and the belt round it (#1466)
  mark('driveBelt', 0, 0.334, 0.330);
  mark('dipstickLoop', -0.112, 0.634, 0.262);
  mark('rockerCover', 0, 0.554, 0.585);
  mark('valveAdjusters', 0.040, 0.548, 0.565);
  mark('crankNut', 0, 0.420, 0.560);
  mark('sump', 0, 0.384, 0.330);
  mark('engineMounts', 0.098, 0.394, 0.330);
  mark('engineTop', 0, 0.722, 0.330);
  // The cap over the plug and its lead round to the coil. The cap's origin is at the coil, where the lead joins, so pulled off it swings about there
  // (handJobHost.ts, `offQuaternion`) and the lead stays joined.
  const joint = new THREE.Vector3(-0.070, 0.050, -0.060);
  const from = along.clone().multiplyScalar(0.014).add(seat.position).sub(joint);
  const to = along.clone().multiplyScalar(0.058).add(seat.position).sub(joint);
  const over: Vec3 = [to.x - 0.022, to.y + 0.012, to.z - 0.006];
  const cap = put(merged([turned(from, to, [[0.0100, 0], [0.0100, 0.026], [0.0075, 0.034], [0.0075, 0.044], [0.0001, 0.046]], 9), cableGeometry([to.toArray(), over, [0, 0, 0]], 0.0035, { sag: 0.004 })]), MAT.rubber, cyl, 'plugCap');
  cap.userData.named = true;
  cap.position.copy(joint);
  cap.userData.offQuaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(to, along).normalize(), 0.6);
  put(box(0.030, 0.026, 0.044, -0.070, 0.050, -0.072, 0.004), MAT.plastic, cyl); // the coil the lead runs from
  mergeStatic(cyl);
}

/** The engine with all that is on it, the tank and the battery behind, and the pull start's cord out to where you can reach it. */
export function addMowerEngine(root: THREE.Object3D, MAT: MatSet, rust: THREE.Material, amber: THREE.Material, white: THREE.Material, sheet: MowerSheet): void {
  const [sx, sz] = MOWER_ENGINE.shaft;
  addBarrel(root, MAT);
  // The crankcase on its base, the starter motor and the coil's bracket, the carb and its bowl.
  put(merged([
    upright(roundedOutline(0.196, 0.210, 0.040, 3, [sx, sz]), 0.386, 0.402, 0.003), upright(roundedOutline(0.170, 0.180, 0.050, 3, [sx, sz + 0.004]), 0.402, 0.560, 0.004), box(0.130, 0.130, 0.040, 0, 0.490, 0.425, 0.006),
    ...[1, -1].flatMap((s) => [1, -1].map((e) => turned([s * 0.084, 0.400, sz + e * 0.090], [s * 0.084, 1, sz + e * 0.090], [[0.0090, 0], [0.0090, 0.008], [0.0001, 0.009]], 6))),
    box(0.040, 0.036, 0.044, 0.106, 0.478, 0.395, 0.005), rod([0.064, 0.494, 0.412], [0.100, 0.482, 0.398], 0.0140, 8), rod([0.112, 0.484, 0.400], [0.112, 0.572, 0.440], 0.0130, 8), box(0.052, 0.003, 0.060, 0.108, 0.5015, 0.366, 0.001),
  ]), MAT.engine, root);
  put(merged([
    rod([-0.112, 0.404, 0.300], [-0.112, 0.520, 0.300], 0.0290, 12), turned([-0.112, 0.516, 0.300], [-0.112, 1, 0.300], [[0.0290, 0], [0.0240, 0.012], [0.0001, 0.014]], 12), turned([0.106, 0.462, 0.395], [0.106, 0, 0.395], [[0.0180, 0], [0.0180, 0.022], [0.0100, 0.028], [0.0001, 0.029]], 10),
  ]), MAT.alloy, root);
  // The black cowl: round over the flywheel with the starter's drum on it, and square on forward over the barrel; and the air cleaner's box beside it with its knob.
  const cowl: [number, number][] = [[0.066, 0.655], [0.074, 0.640], [0.074, 0.440], [0.106, 0.400], [0.122, 0.330], [0.108, 0.268], [0.062, 0.222], [0, 0.208]];
  put(merged([
    upright([...cowl, ...cowl.slice(0, -1).reverse().map(([x, z]): [number, number] => [-x, z])], 0.560, 0.636, 0.008),
    turned([sx, 0.634, sz], [sx, 1, sz], [[0.0900, 0], [0.0860, 0.022], [0.0720, 0.024], [0.0720, 0.056], [0.0620, 0.066], [0.0001, 0.068]], 20), box(0.034, 0.040, 0.052, -0.066, 0.676, 0.268, 0.004),
    box(0.086, 0.062, 0.150, 0.110, 0.600, 0.470, 0.012), turned([0.110, 0.630, 0.470], [0.110, 1, 0.470], [[0.0150, 0], [0.0150, 0.010], [0.0001, 0.011]], 8), rib(0.028, 0.010, 0.006, 0.110, 0.644, 0.470),
    bentTube([[-0.112, 0.402, 0.252], [-0.112, 0.560, 0.252], [-0.112, 0.606, 0.260]], 0.0105, { bend: 0.03, steps: 1, radial: 8 }), turned([-0.112, 0.604, 0.262], [-0.112, 1, 0.262], [[0.0170, 0], [0.0170, 0.014], [0.0080, 0.018], [0.0080, 0.030], [0.0001, 0.031]], 10),
    ...[0.076].map((x) => box(0.012, 0.012, 0.012, x, 0.660, 0.120, 0.002)),
  ]), MAT.plastic, root);
  // The tank, and the battery with its terminals and strap.
  put(merged([box(0.128, 0.310, 0.108, -0.070, 0.650, 0.088, 0.014)]), amber, root);
  put(box(0.106, 0.150, 0.100, 0.076, 0.580, 0.100, 0.004), white, root);
  put(merged([box(0.108, 0.024, 0.102, 0.076, 0.512, 0.100, 0.001), ...[0.068, 0.132].map((z) => rod([0.076, 0.655, z], [0.076, 0.668, z], 0.0075, 8)), box(0.016, 0.004, 0.104, 0.034, 0.657, 0.100, 0.001), ...[1, -1].map((e) => rod([0.034, 0.520, 0.100 + e * 0.0525], [0.034, 0.662, 0.100 + e * 0.0525], 0.0030, 5)), box(0.272, 0.004, 0.120, 0, 0.500, 0.096, 0.001), ...[1, -1].map((s) => box(0.012, 0.118, 0.020, s * 0.128, 0.442, 0.120, 0.002))]), MAT.steel, root);
  markBattery(root, { battery: [0.076, 0.616, 0.100], red: [0.076, 0.664, 0.132], black: [0.076, 0.664, 0.068], holdDown: [0.034, 0.656, 0.100] });
  // The silencer: a can on its side low at the front on the left, a slotted guard round its end, and its pipe out of the head.
  const [ex, ey, ez] = MOWER_ENGINE.silencer;
  const can = put(merged([
    turned([ex - 0.060, ey, ez], [1, ey, ez], [[0.0001, 0], [0.0440, 0.001], [0.0470, 0.006], [0.0470, 0.074], [0.0510, 0.077], [0.0510, 0.082], [0.0340, 0.086], [0.0320, 0.094], [0.0001, 0.095]], 18),
    ...[0, 1, 2].map((i) => rib(0.003, 0.0060, 0.044, ex + 0.0355, ey - 0.012 + i * 0.012, ez)), box(0.066, 0.004, 0.110, ex - 0.022, ey + 0.055, ez - 0.002, 0.001), box(0.066, 0.070, 0.004, ex - 0.022, ey + 0.022, ez + 0.054, 0.001),
  ]), rust, root, 'silencer');
  can.userData.named = true; // kept by name for the exhaust jobs (#1463)
  put(merged([bentTube([[0.050, 0.470, 0.560], [0.074, 0.462, 0.590], [ex - 0.056, ey, ez - 0.010]], 0.0130, { bend: 0.02, steps: 2, radial: 8 })]), rust, root);
  partMark(root, 'exhaustJoint', ex - 0.060, ey, ez - 0.004);
  partMark(root, 'exhaustTip', ex + 0.045, ey - 0.010, ez);
  // The pull start: its cord brought out low on the right under the bonnet, through an eye on a strap, to a T handle.
  put(merged([box(0.004, 0.130, 0.022, -0.1470, 0.446, 0.440, 0.001), new THREE.TorusGeometry(0.0085, 0.0028, 5, 10).rotateY(Math.PI / 2).translate(-0.1500, 0.500, 0.440)]), MAT.steel, root);
  put(merged([cableGeometry([[-0.080, 0.670, 0.262], [-0.124, 0.560, 0.400], [-0.150, 0.500, 0.440], [-0.172, 0.500, 0.440]], 0.0026, { sag: 0.004, steps: 3, radial: 5 })]), MAT.rubber, root, 'pullCord');
  const handle = put(merged([turned([0.022, 0, 0], [-1, 0, 0], [[0.0060, 0], [0.0095, 0.006], [0.0095, 0.014], [0.0001, 0.015]], 8), box(0.020, 0.021, 0.086, 0, 0, 0, 0.007)]), MAT.plastic, root, 'pullHandle');
  handle.position.set(-0.180, 0.500, 0.440);
  handle.userData.named = true; // where a girl stands to pull it, and puts her hand (npc/companionControlHands.ts)
  const lid = new THREE.Mesh(box(0.140, 0.004, 0.200, 0, 0.634, 0.545, 0.001));
  stickers(root, sheet, [stuck(sheet.engine, 0.100, lid, [0, 1, 0.560], [0, -1, 0], [-1, 0, 0], [1, 1])]);
}
