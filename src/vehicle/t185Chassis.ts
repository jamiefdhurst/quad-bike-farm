import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, lathe, mergeStatic, rod } from './quadGeometry.ts';
import { box, merged, pair, put, strip } from './quadPieces.ts';
import { hexBolt, plate, rib, turned } from './barPieces.ts';
import { partMark } from './partMarks.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { treadTyre } from './detail/tread.ts';
import { buildChainDrive } from './detail/chainDrive.ts';
import { forkZ, T185_ARM, T185_CHAIN, T185_FORK, T185_FRAME, T185_PEGS, T185_RAKE, T185_STOOD, T185_WHEELS } from './t185Body.ts';

// What the old three-wheeler rolls on (#2341), off photos of a real one: three balloons on dished silver rims, the fork's legs bowed out round the front one,
// the single tube down to a cradle, the pegs, and the back axle on its arms with the chain.

const R = T185_WHEELS.radius;

let shared: THREE.BufferGeometry | undefined;
const tyre = (): THREE.BufferGeometry => (shared ??= treadTyre('trikeKnob', { radius: R, width: T185_WHEELS.width, rimR: T185_WHEELS.rim, segments: 24, open: true }));

/** The tyre on its silver rim, two dishes back to back with a small pressed hub deep between them: all of it turns with the wheel. `front` has a hub each side of the axle, the back ones a big nut outside. */
export function buildT185Spin(spin: THREE.Object3D, MAT: MatSet, front: boolean, side: number): void {
  const { rim: r, rimHalf: h } = T185_WHEELS;
  put(tyre(), MAT.rubber, spin);
  const half: [number, number][] = [[r + 0.0060, h - 0.0060], [r + 0.0085, h], [r + 0.0060, h + 0.0040], [r - 0.0080, h - 0.0080], [r - 0.0170, h - 0.0380], [r - 0.0220, 0.026], [0.0320, 0.018]];
  put(strip(toCreasedNormals(lathe([...half, ...half.slice().reverse().map(([a, b]): [number, number] => [a, -b])], 20), 0.5).rotateZ(-Math.PI / 2)), MAT.alloy, spin);
  const nuts = (s: number): THREE.BufferGeometry[] => Array.from({ length: 4 }, (_, i) => { const a = (i / 4) * Math.PI * 2 + 0.6; return hexBolt([s * 0.014, Math.sin(a) * 0.043, Math.cos(a) * 0.043], [s * 0.028, Math.sin(a) * 0.043, Math.cos(a) * 0.043], 0.0085); });
  put(merged([
    ...(front ? [1, -1] : [side]).flatMap((s) => [...nuts(s), turned([s * (front ? 0.010 : -0.002), 0, 0], [s, 0, 0], front ? [[0.0330, 0], [0.0310, 0.024], [0.0240, 0.030], [0.0240, 0.070], [0.0150, 0.074], [0.0001, 0.074]] : [[0.0330, 0], [0.0330, 0.024], [0.0270, 0.025], [0.0260, 0.006], [0.0150, 0.006], [0.0150, 0.016], [0.0001, 0.017]], 9)]),
    ...(front ? [] : [turned([-side * 0.010, 0, 0], [-side, 0, 0], [[0.0330, 0], [0.0330, 0.050], [0.0001, 0.050]], 12)]),
    turned([(front ? 1 : side) * (h - 0.032), r - 0.013, 0], [(front ? 1 : side) * h, r - 0.022, 0], [[0.0045, 0], [0.0045, 0.022], [0.0032, 0.024], [0.0032, 0.032], [0.0001, 0.033]], 7), // the valve
  ]), MAT.chrome, spin);
  mergeStatic(spin);
}

/** The front wheel's fixed side, about the axle: the fork's two heavy legs, and the axle between their feet with its nuts. */
export function buildT185Fork(wheel: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const F = T185_FORK;
  const at = (s: number, x: number, y: number): Vec3 => [s * x, y - R, forkZ(y) - T185_WHEELS.frontZ];
  put(merged([1, -1].flatMap((s) => [
    bentTube(F.legs.map(([x, y]) => at(s, x, y)), F.r, { bend: 0.018, steps: 1, radial: 7 }),
    plate([[-0.024, -0.030], [0.024, -0.030], [0.028, -0.008], [0.022, 0.036], [-0.022, 0.036], [-0.028, -0.008]], s * 0.1610 - 0.007, 0.014, 0.003).rotateY(Math.PI / 2), // the flat foot the axle goes through
  ])), paint, wheel);
  put(merged([rod([-0.170, 0, 0], [0.170, 0, 0], 0.0095, 12), ...[1, -1].flatMap((s) => [hexBolt([s * 0.166, 0, 0], [s * 0.182, 0, 0], 0.0145), rod([s * 0.180, 0, 0], [s * 0.190, 0, 0], 0.0080, 6)])]), MAT.chrome, wheel);
}

// Frame ------------------------------------------------------------------------

/** The frame: the head tube, the one thick tube down from it, the cradle's pair under the engine and up to the seat, the rails, and the plates the engine hangs in. */
export function addT185Frame(root: THREE.Object3D, MAT: MatSet): void {
  const F = T185_FRAME;
  const head = (y: number): Vec3 => [0, y, forkZ(y) - F.stem];
  const run = (pts: readonly Vec3[]): Vec3[] => pts.map(([z, y, x]): Vec3 => [x, y, z]);
  const facing = (outline: readonly (readonly [number, number])[], x: number, deep: number): THREE.BufferGeometry => plate(outline.map(([z, y]): [number, number] => [-z, y]), x, deep, 0.001).rotateY(Math.PI / 2);
  put(merged([
    rod(head(F.head[0]), head(F.head[1]), 0.0270, 10), ...[F.head[0], F.head[1] - 0.012].map((y) => rod(head(y), head(y + 0.012), 0.0310, 10)),
    bentTube([head(F.head[0] + 0.040), ...F.down.map(([z, y]): Vec3 => [0, y, z])], 0.0215, { bend: 0.06, steps: 2, radial: 10 }),
    ...pair(run(F.cradle), 0.0135, { bend: 0.034, steps: 3, radial: 6 }), ...pair(run(F.rails), 0.0125, { bend: 0.05, steps: 1, radial: 6 }),
    rod([-0.100, 0.300, -0.243], [0.100, 0.300, -0.243], 0.0130, 7), rod([-0.074, 0.160, -0.030], [0.074, 0.160, -0.030], 0.0110, 6), rod([-0.090, 0.160, -0.152], [0.090, 0.160, -0.152], 0.0110, 6), rod([-0.082, 0.592, -0.350], [0.082, 0.592, -0.350], 0.0100, 6),
    ...[1, -1].map((s) => facing(F.plate, s * 0.0230 - 0.002, 0.004)), rod([-0.022, 0.286, 0.140], [0.022, 0.286, 0.140], 0.0110, 8),
    box(0.160, 0.004, 0.150, 0, 0.1490, -0.090, 0.001), // the plate that takes the knocks underneath
    ...pair([[0.148, 0.560, -0.258], [0.152, 0.594, -0.305], [0.150, 0.624, -0.400], [0.141, 0.646, -0.500]], 0.0140, { bend: 0.03, steps: 1, radial: 5 }), // what the seat's edges and the mudguard rest on, so no daylight shows between them
    ...[1, -1].map((s) => rib(0.010, 0.016, 0.030, s * 0.146, 0.594, -0.286)), rod([-0.150, 0.600, -0.292], [0.150, 0.600, -0.292], 0.0070, 7), rod([-0.146, 0.470, -0.194], [0.146, 0.470, -0.194], 0.0070, 7), // what the side panels and the mudguard are screwed to
    rod([-0.300, 0.612, -0.560], [0.300, 0.612, -0.560], 0.0085, 8), ...[1, -1].map((s) => rod([s * 0.300, 0.612, -0.560], [s * 0.300, 0.677, -0.560], 0.0085, 6)),
  ]), MAT.frame, root);
  put(merged(F.bolts.flatMap(([z, y]) => [1, -1].map((s) => hexBolt([s * 0.018, y, z], [s * 0.034, y, z], 0.0090)))), MAT.chrome, root).userData.farOff = true;
}

/** The foot rests, folding pegs with rubber blocks on a bar off the cradle's foot, the brake pedal ahead of the right one and the gear pedal ahead of the left. */
export function addT185Pegs(root: THREE.Object3D, MAT: MatSet): void {
  const P = T185_PEGS;
  const y = P.y - T185_STOOD; // the pegs are fixed points in the model's frame, and all else here is off the ground
  for (const s of [1, -1]) {
    put(merged([box(P.long - 0.012, 0.024, P.wide, -s * 0.004, 0, 0, 0.004), ...[-0.054, -0.036, -0.018, 0, 0.018, 0.036, 0.054].map((x) => rib(0.0085, 0.0050, P.wide - 0.004, x - s * 0.004, 0.0140, 0))]), MAT.rubber, root, s > 0 ? 'pegLeft' : 'pegRight').position.set(s * P.x, y, P.z);
  }
  const out = P.x + P.long / 2;
  put(merged([1, -1].flatMap((s) => [
    rod([s * 0.070, y, P.z], [s * (out - 0.004), y, P.z], 0.0100, 9), box(0.0060, 0.0400, P.wide + 0.008, s * (out - 0.004), y + 0.002, P.z, 0.0015),
    box(0.014, 0.036, 0.046, s * 0.176, y, P.z, 0.002), rod([s * 0.160, y - 0.006, P.z - 0.026], [s * 0.160, y - 0.006, P.z + 0.026], 0.0075, 7), // the hinge it folds up on
  ])), MAT.frame, root);
  // The gear pedal on the left, off its shaft out of the gearbox and forward over your boot to a round rubber.
  put(merged([
    turned([0.098, 0.281, -0.095], [1, 0.281, -0.095], [[0.0095, 0], [0.0095, 0.052], [0.0135, 0.053], [0.0135, 0.070], [0.0001, 0.071]], 10),
    bentTube([[0.158, 0.281, -0.095], [0.172, 0.286, -0.040], [0.188, 0.294, 0.040], [0.200, 0.299, 0.092]], 0.0062, { bend: 0.03, steps: 2, radial: 7 }), rod([0.192, 0.299, 0.092], [0.256, 0.299, 0.092], 0.0055, 7),
  ]), MAT.chrome, root);
  put(turned([0.210, 0.299, 0.092], [1, 0.299, 0.092], [[0.0060, 0], [0.0110, 0.001], [0.0115, 0.005], [0.0115, 0.042], [0.0090, 0.046], [0.0001, 0.047]], 12), MAT.rubber, root);
  partMark(root, 'gearPedal', 0.232, 0.299, 0.092);
  // The brake pedal on the right: off its shaft behind the cradle, inside your boot and out ahead of it to a toothed pad.
  put(merged([
    rod([-0.080, 0.205, -0.170], [-0.128, 0.205, -0.170], 0.0120, 10), bentTube([[-0.120, 0.205, -0.170], [-0.128, 0.150, -0.110], [-0.140, 0.136, -0.020], [-0.150, 0.138, 0.080], [-0.176, 0.142, 0.128]], 0.0068, { bend: 0.03, steps: 2, radial: 7 }),
    box(0.056, 0.0060, 0.032, -0.200, 0.146, 0.128, 0.0014), ...[-0.0110, 0, 0.0110].map((z) => rib(0.052, 0.0040, 0.0026, -0.200, 0.1505, 0.128 + z)),
  ]), MAT.steel, root);
  partMark(root, 'brakePedal', -0.200, 0.149, 0.128);
}

// The back axle and the springs ------------------------------------------------------

/** What the springs move besides the wheels: the arms the back axle is on with the chain, and the axle, which tips as one wheel goes higher than the other. */
export interface T185Sprung { rear: THREE.Object3D; chain: THREE.Object3D; axle: THREE.Object3D }

/** Where the wheels' middles are drawn against the body: where they stand in play. */
export const T185_WHEEL_Y = R + T185_STOOD;

/** The back axle in its housing, on two arms from the cradle's back with a black guard under them, and the chain on its left: drawn with the wheels where they stand in play. */
export function addT185RearEnd(root: THREE.Object3D, MAT: MatSet): T185Sprung {
  const up = T185_STOOD;
  const [z, y] = [T185_WHEELS.rearZ, T185_WHEEL_Y];
  const A = T185_ARM;
  const rear = new THREE.Group();
  const chain = new THREE.Group();
  for (const g of [rear, chain]) {
    g.userData.keep = true;
    root.add(g);
  }
  put(merged([
    ...pair([[A.x, A.y + up, A.z], [A.x + 0.006, A.y + up, A.z - 0.120], [A.x + 0.006, y, z + 0.030]], 0.0165, { bend: 0.05, steps: 2, radial: 9 }), ...[1, -1].map((s) => rod([s * (A.x - 0.016), A.y + up, A.z], [s * (A.x + 0.016), A.y + up, A.z], 0.0225, 12)),
    rod([-A.x, y, z + 0.150], [A.x, y, z + 0.150], 0.0130, 8),
    // The guard under the axle and the sprocket, bent up behind them.
    box(0.180, 0.0040, 0.190, 0.010, y - 0.088, z + 0.090, 0.001), box(0.180, 0.0040, 0.066, 0.010, -0.0, 0.0, 0.001).rotateX(0.85).translate(0, y - 0.0635, z - 0.0265), ...[1, -1].map((s) => rib(0.0050, 0.086, 0.030, s * 0.074, y - 0.045, z + 0.160)),
  ]), MAT.frame, rear);
  buildChainDrive(chain, { x: T185_CHAIN.x, front: { y: T185_CHAIN.front.y + up, z: T185_CHAIN.front.z, r: T185_CHAIN.front.r }, rear: { y, z, r: T185_CHAIN.rearR }, guard: false });
  const top: [number, number][] = [[-0.196, 0.392], [-0.216, 0.404], [-0.330, 0.412], [-0.450, 0.412], [-0.560, 0.404], [-0.600, 0.392], [-0.600, 0.380], [-0.540, 0.388], [-0.400, 0.396], [-0.240, 0.386]];
  put(merged([
    plate([[-0.196, 0.392], [-0.180, 0.350], [-0.190, 0.312], [-0.222, 0.300], [-0.262, 0.312], [-0.300, 0.396]].map(([a, b]): [number, number] => [-a, b + up]), T185_CHAIN.x + 0.0110, 0.0030, 0.0008).rotateY(Math.PI / 2), // and down over the engine's sprocket
    plate(top.map(([a, b]): [number, number] => [-a, b + up]), T185_CHAIN.x + 0.0110, 0.0030, 0.0008).rotateY(Math.PI / 2),
    ...top.slice(1, 5).map(([a, b], i) => { const [c, d] = top[i + 2]; return box(0.0290, 0.0030, Math.hypot(a - c, b - d) + 0.003, 0, 0, 0, 0.0008).rotateX(-Math.atan2(b - d, a - c)).translate(T185_CHAIN.x - 0.0005, (b + d) / 2 + up, (a + c) / 2); }),
    rib(0.040, 0.0040, 0.016, T185_CHAIN.x - 0.022, 0.4100 + up, -0.400), rib(0.0040, 0.110, 0.016, A.x + 0.0215, 0.356 + up, -0.400),
  ]), MAT.frame, chain, 'chainGuard');
  const axle = new THREE.Group();
  axle.userData.keep = true;
  axle.position.set(0, y, z);
  rear.add(axle);
  put(merged([rod([-0.115, 0, 0], [0.115, 0, 0], 0.0420, 12), ...[1, -1].map((s) => turned([s * 0.110, 0, 0], [s, 0, 0], [[0.0500, 0], [0.0500, 0.012], [0.0001, 0.014]], 12)), box(0.060, 0.030, 0.050, 0, 0.040, 0.010, 0.006)]), MAT.frame, axle, 'axleHousing');
  put(rod([-T185_WHEELS.halfTrack + 0.030, 0, 0], [T185_WHEELS.halfTrack - 0.030, 0, 0], 0.0135, 8), MAT.steel, axle);
  return { rear, chain, axle };
}

const ACROSS = new THREE.Vector3(1, 0, 0);
const tipped = new THREE.Vector3();

/** Turns `part` about [y, z] so that what it holds at the axle's drawn place is at the axle where the springs have it, stretched a little as our wheels go straight up and down. */
function reachAxle(part: THREE.Object3D, axleY: number, [y, z]: readonly [number, number]): void {
  const [dz, was, now] = [z - T185_WHEELS.rearZ, T185_WHEEL_Y - y, axleY - y];
  const turn = Math.atan2(now, dz) - Math.atan2(was, dz);
  const long = Math.hypot(now, dz) / Math.hypot(was, dz);
  part.rotation.x = turn;
  part.scale.set(1, long, long);
  part.position.set(0, y - long * (y * Math.cos(turn) - z * Math.sin(turn)), z - long * (y * Math.sin(turn) + z * Math.cos(turn)));
}

/**
 * Stands what goes with the wheels where the springs have them, each frame as quad.ts has put the wheels: the front wheel back along the fork's slope, so its legs
 * slide up into the tubes on the bars, the back axle on its arms, and the chain about the engine's sprocket. `wheelY` is each wheel's height in the body's frame,
 * the front's first. Nothing moves where they stand in play.
 */
export function poseT185Springs({ rear, chain, axle }: T185Sprung, front: THREE.Object3D, wheelY: readonly number[]): void {
  const [f, l, r] = wheelY;
  const back = T185_RAKE * (f - T185_WHEEL_Y);
  front.position.x -= back * Math.sin(front.rotation.y);
  front.position.z -= back * Math.cos(front.rotation.y);
  reachAxle(rear, (l + r) / 2, [T185_ARM.y + T185_STOOD, T185_ARM.z]);
  reachAxle(chain, (l + r) / 2, [T185_CHAIN.front.y + T185_STOOD, T185_CHAIN.front.z]);
  // Tipped from one wheel to the other, in the arms' own frame, which has turned.
  const tip = Math.atan2(l - r, T185_WHEELS.halfTrack * 2);
  const { x: turn } = rear.rotation;
  axle.quaternion.setFromUnitVectors(ACROSS, tipped.set(Math.cos(tip), Math.sin(tip) * Math.cos(turn), -Math.sin(tip) * Math.sin(turn)));
}
