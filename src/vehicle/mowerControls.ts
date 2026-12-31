import * as THREE from 'three';
import { bentTube, rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { boot, hexBolt, rib, turned } from './barPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { onTowerBack } from './mowerDash.ts';
import { facing } from './mowerPanels.ts';
import { MOWER_FACE, MOWER_FUEL, MOWER_STEER } from './mowerBody.ts';

// What you drive the mower with (#2342), each control off photos of real ones: the wheel on its bare column, the blade's lever up beside it, the choke's slide on
// the tower's back, the one ribbed pedal, the gear levers and the parking brake down by the seat, and the fuel tap. Heights are off the ground (MOWER_STOOD).

const LEVER: [number, number][] = [[0.0001, 0], [0.0075, 0.0005], [0.0090, 0.004], [0.0150, 0.016], [0.0190, 0.030], [0.0185, 0.044], [0.0120, 0.052], [0.0001, 0.053]];

/**
 * The column, leaning back towards the driver, with the wheel on it in the group it turns in: a black padded rim on three flat steel spokes bolted to its hub. In
 * the body's own frame, as your hands on it are.
 */
export function addMowerSteering(root: THREE.Object3D, MAT: MatSet): THREE.Group {
  const S = MOWER_STEER;
  const column = new THREE.Group();
  column.name = 'steerColumn';
  column.position.set(S.base[0], S.base[1], S.base[2]);
  column.rotation.x = -S.tilt; // the top leans back, towards the rider (-z)
  root.add(column);
  put(merged([boot([0, 0.150, 0], [0, 0.222, 0], 0.036, 0.018, 3, 14)]), MAT.plastic, column);
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  bars.position.set(0, 0.05, 0);
  column.add(bars);
  const high = S.length + 0.02;
  put(merged([rod([0, 0, 0], [0, high - 0.036, 0], 0.0125, 10)]), MAT.steel, bars);
  const wheel = new THREE.Group();
  wheel.name = 'steeringWheel';
  wheel.userData.keep = true;
  wheel.position.set(0, high, 0);
  bars.add(wheel);
  put(merged([
    new THREE.TorusGeometry(S.wheelR, 0.0138, 9, 42).rotateX(Math.PI / 2), turned([0, -0.052, 0], [0, 1, 0], [[0.0001, 0], [0.0200, 0.0005], [0.0260, 0.010], [0.0260, 0.022], [0.0001, 0.022]], 14),
  ]), MAT.plastic, wheel);
  // Each spoke is a flat bar, up from the hub and out to the rim, with two bolts at the hub.
  const spoke = [box(0.030, 0.0036, 0.060, 0, -0.0282, 0.022, 0.001), box(0.024, 0.0036, 0.128, 0, 0, 0, 0.001).rotateX(-0.215).translate(0, -0.0155, 0.112), hexBolt([0, -0.028, 0.034], [0, -0.0205, 0.034], 0.0062)];
  put(merged([Math.PI, Math.PI / 3, -Math.PI / 3].flatMap((a) => spoke.map((g) => g.clone().rotateY(a))).concat([turned([0, -0.030, 0], [0, 1, 0], [[0.0160, 0], [0.0160, 0.007], [0.0095, 0.008], [0.0095, 0.016], [0.0001, 0.018]], 6)])), MAT.steel, wheel);
  // Where a girl driving it holds the rim, low on each side, at about twenty to four (#193). The wheel's -z is the near, low side of its rim, towards the seat.
  for (const side of [1, -1]) {
    const grip = new THREE.Object3D();
    grip.name = side > 0 ? 'gripLeft' : 'gripRight';
    grip.userData.keep = true;
    grip.position.set(side * S.wheelR * 0.87, 0, -S.wheelR * 0.5);
    wheel.add(grip);
  }
  const hands = new THREE.Object3D();
  hands.name = 'riderHands';
  hands.position.set(0, high, 0);
  bars.add(hands);
  return bars;
}

/** The levers and the pedal: the blade's beside the wheel, which the game swings, the choke's slide, which it moves up its slot, and those that are only drawn. */
export function addMowerLevers(root: THREE.Object3D, MAT: MatSet, chokeSign: THREE.Object3D): void {
  // The blade's: a flat steel bar out of the tower's top on the left, bent out past the wheel, with a black grip.
  const blade = new THREE.Group();
  blade.name = 'bladeLever';
  blade.userData.keep = true;
  blade.position.set(0.120, 0.914, 0.086);
  blade.userData.restAngle = 0.5; // off; the game swings it back to engage (quad.ts)
  blade.rotation.x = 0.5;
  root.add(blade);
  const arm: Vec3[] = [[0, -0.012, 0], [0.012, 0.030, 0], [0.050, 0.066, 0], [0.108, 0.100, 0]];
  put(merged([bentTube(arm, 0.0062, { bend: 0.02, steps: 2, radial: 6 }), rod([0, 0, -0.012], [0, 0, 0.012], 0.0110, 10)]), MAT.steel, blade);
  put(turned([0.090, 0.0895, 0], [0.090 + 0.863, 0.0895 + 0.506, 0], LEVER, 12), MAT.plastic, blade);
  put(turned([0.120, 0.900, 0.086], [0.120, 1, 0.086], [[0.0240, 0], [0.0215, 0.0230], [0.0160, 0.0290], [0.0001, 0.0295]], 12), MAT.plastic, root); // the rubber it comes up through

  // The choke's: a black tab standing out of a slot in the tower's back. Its mount's +y runs down it, so the game's pulling down slides it up.
  const slot = onTowerBack(MOWER_FACE.x, MOWER_FACE.choke);
  const mount = new THREE.Group();
  mount.userData.keep = true;
  mount.applyMatrix4(slot);
  mount.rotateZ(Math.PI);
  root.add(mount);
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.userData.baseY = 0;
  choke.userData.travel = 0.05;
  mount.add(choke);
  put(merged([box(0.004, 0.012, 0.026, 0, 0, 0.012, 0.001), box(0.020, 0.013, 0.013, 0, 0, 0.028, 0.004), ...[-0.0055, 0, 0.0055].map((x) => rib(0.0014, 0.012, 0.0014, x, 0, 0.0350))]), MAT.plastic, choke);
  put(merged([box(0.024, 0.086, 0.003, 0, 0.025, 0.001, 0.001)].map((g) => g.applyMatrix4(slot))), MAT.steel, root);
  put(merged([rib(0.0060, 0.066, 0.0010, 0, 0.025, 0.0026)].map((g) => g.applyMatrix4(slot))), MAT.hole, root);
  chokeSign.applyMatrix4(new THREE.Matrix4().multiplyMatrices(slot, new THREE.Matrix4().makeTranslation(-0.022, 0.050, 0.0012)));
  root.add(chokeSign);

  // The pedal through on the right, a ribbed rubber roller on a bent rod, and the rod back from it along the frame.
  const [a, b]: Vec3[] = [[-0.292, 0.520, 0.262], [-0.196, 0.520, 0.262]];
  put(merged([bentTube([b, [-0.164, 0.516, 0.258], [-0.158, 0.470, 0.240], [-0.158, 0.400, 0.200]], 0.0068, { bend: 0.016, steps: 2, radial: 7 }), rod([-0.148, 0.400, 0.200], [-0.172, 0.400, 0.200], 0.0130, 9)]), MAT.steel, root);
  put(merged([turned(b, a, [[0.0001, -0.005], [0.0120, -0.004], [0.0190, 0], [0.0190, 0.088], [0.0150, 0.096], [0.0001, 0.098]], 12), ...Array.from({ length: 9 }, (_, i) => rib(0.084, 0.0040, 0.0050, 0, 0.0195, 0).rotateX((i / 9) * Math.PI * 2).translate((a[0] + b[0]) / 2 - 0.0005, a[1], a[2]))]), MAT.rubber, root);

  // The gear and range levers up through the tunnel's top on the right, and the parking brake's down outside it with its spring.
  const stick = (from: Vec3, to: Vec3): THREE.BufferGeometry[] => [rod(from, to, 0.0050, 6)];
  const knobs: [Vec3, Vec3][] = [[[-0.112, 0.560, -0.030], [-0.124, 0.640, -0.044]], [[-0.112, 0.560, -0.088], [-0.122, 0.612, -0.094]], [[-0.162, 0.400, -0.160], [-0.164, 0.520, -0.176]]];
  put(merged([...knobs.flatMap(([p, q]) => stick(p, q)), ...Array.from({ length: 7 }, (_, i) => new THREE.TorusGeometry(0.0085, 0.0018, 4, 8).rotateX(Math.PI / 2).rotateX(-0.133).translate(-0.1622 - i * 0.0001, 0.412 + i * 0.0075, -0.1616 - i * 0.0010)), rod([-0.146, 0.404, -0.160], [-0.170, 0.404, -0.160], 0.0090, 8)]), MAT.steel, root);
  put(merged([...knobs.map(([p, q]) => turned(q, [q[0] * 2 - p[0], q[1] * 2 - p[1], q[2] * 2 - p[2]], LEVER.map(([r, y]): [number, number] => [r * 0.92, y * 0.86]), 10)), ...[-0.030, -0.088].map((z) => rib(0.018, 0.003, 0.050, -0.112, 0.5605, z))]), MAT.plastic, root);
}

/** The fuel tap on the left under the back of the bonnet: a brass body on a strap from the frame, a black lever the game turns, and its hoses. */
export function addMowerTap(root: THREE.Object3D, MAT: MatSet, brass: THREE.Material): void {
  const [x, y, z] = MOWER_FUEL.tap;
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  tap.position.set(x, y, z);
  root.add(tap);
  put(merged([rod([0.004, 0, 0], [0.014, 0, 0], 0.0080, 10), box(0.007, 0.010, 0.034, 0.0165, 0, 0.012, 0.002)]), MAT.plastic, tap);
  put(merged([rod([x - 0.016, y, z], [x + 0.005, y, z], 0.0115, 10), rod([x - 0.006, y - 0.022, z], [x - 0.006, y + 0.022, z], 0.0055, 7)]), brass, root);
  put(merged([
    facing([[z - 0.014, 0.380], [z + 0.014, 0.380], [z + 0.012, y + 0.010], [z - 0.012, y + 0.010]], x - 0.0185, 0.0025),
    bentTube([[x - 0.006, y + 0.020, z], [x - 0.008, y + 0.050, z - 0.006], [x - 0.060, 0.580, z - 0.050]], 0.0046, { bend: 0.02, steps: 2, radial: 6 }), bentTube([[x - 0.006, y - 0.020, z], [x - 0.010, y - 0.044, z + 0.020], [0.112, 0.468, 0.380]], 0.0046, { bend: 0.02, steps: 2, radial: 6 }),
  ]), MAT.rubber, root);
}
