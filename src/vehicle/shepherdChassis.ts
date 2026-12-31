import * as THREE from 'three';
import { bentTube, lathe, mergeStatic, rod, sweepGeometry } from './quadGeometry.ts';
import { box, merged, pair, put, strip } from './quadPieces.ts';
import { boltHead, hexBolt, plate, rib, turned } from './barPieces.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { partMark } from './partMarks.ts';
import { reachAxle } from './springPose.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { treadTyre } from './detail/tread.ts';
import { buildChainDrive } from './detail/chainDrive.ts';
import { AG_CHAIN, AG_CHAINCASE, AG_FORK, AG_FRAME, AG_PEGS, AG_PILLION_HANGER, AG_PILLION_PEGS, AG_RAKE, AG_SHOCK, AG_STAND, AG_SWINGARM, AG_WHEELS, forkZ } from './shepherdBody.ts';

// What the farm bike rolls on (#2339), off photos of a real one: bright spoked wheels with knobbly tyres and drum brakes, the fork's silver lower legs, the
// black frame with the bright tubes round its engine, the swing arm with the chain shut in its case, the pedals and rests, and a stand each side.

const R = AG_WHEELS.radius;

// Wheels -----------------------------------------------------------------------

const DRUM = { r: 0.071, half: 0.030 } as const;
/** The shut side of a drum from its face out to the spindle's boss: a plain cone behind, and in front a waist and a flat flange with holes in it. */
const PLAIN: [number, number][] = [[0.0270, 0.0660]];
const DRILLED: [number, number][] = [[0.0420, 0.0645], [0.0420, 0.0690], [0.0520, 0.0697], [0.0520, 0.0730], [0.0240, 0.0736]];

/** The tyre, the alloy rim laced to its drum: all of it turns with the wheel, in `spin`. */
export function buildShepherdSpin(spin: THREE.Object3D, MAT: MatSet, front: boolean): void {
  const rim = front ? AG_WHEELS.rim : AG_WHEELS.rimRear;
  const lip = front ? 0.0300 : 0.0370; // its edges stand just outside the tyre's foot, well inside its walls
  const wide = lip - 0.0060;
  put(treadTyre('scrambler', { radius: R, width: front ? 0.082 : 0.104, rimR: rim - 0.0020, segments: 24, open: true }), MAT.rubber, spin);
  const face: [number, number][] = [[rim + 0.0085, lip - 0.0060], [rim - 0.0020, lip], [rim - 0.0050, wide * 0.66], [rim - 0.0085, 0], [rim - 0.0050, -wide * 0.66], [rim - 0.0020, -lip], [rim + 0.0085, 0.0060 - lip]];
  put(strip(lathe(face, 32).rotateZ(-Math.PI / 2)), MAT.alloy, spin);
  const spokes: THREE.BufferGeometry[] = [];
  const n = 18;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { // half of them each way round
    const a = ((i + (s > 0 ? 0.5 : 0)) / n) * Math.PI * 2;
    const b = a + (i % 2 ? 0.34 : -0.34);
    spokes.push(rod([s * 0.0290, Math.sin(a) * (DRUM.r + 0.004), Math.cos(a) * (DRUM.r + 0.004)], [s * 0.004, Math.sin(b) * (rim - 0.0070), Math.cos(b) * (rim - 0.0070)], 0.0014, 3));
  }
  put(merged(spokes), MAT.chrome, spin).userData.farOff = true;
  // The drum, with a flange each side for the spokes; its open side is shut by the brake's plate. The front's shut side has a smaller drilled flange standing off it.
  const [open, shut] = front ? [1, -1] : [-1, 1];
  put(turned([open * DRUM.half, 0, 0], [shut, 0, 0], [[DRUM.r - 0.004, 0], [DRUM.r + 0.009, 0.001], [DRUM.r + 0.009, 0.0045], [DRUM.r, 0.0070], [DRUM.r, 0.0520], [DRUM.r + 0.009, 0.0555], [DRUM.r + 0.009, 0.0590], [DRUM.r - 0.012, 0.0620], ...(front ? DRILLED : PLAIN), [0.0240, 0.0800], [0.0001, 0.0800]], 18), MAT.alloy, spin, 'hubDrum');
  if (front) put(merged(Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return strip(new THREE.CircleGeometry(0.0046, 6).rotateY(-Math.PI / 2)).translate(DRUM.half - 0.0743, Math.sin(a) * 0.0395, Math.cos(a) * 0.0395); })), MAT.hole, spin).userData.farOff = true;
  mergeStatic(spin);
}

/** The brake's plate on the side `s` of the drum: ribbed like a wheel, with the spindle's boss, and its arm on a shaft. */
function brakePlate(s: number, arm: number): { plate: THREE.BufferGeometry; steel: THREE.BufferGeometry } {
  const x = DRUM.half + 0.0015;
  const [py, pz] = [Math.sin(arm) * 0.044, Math.cos(arm) * 0.044];
  return {
    plate: merged([
      turned([s * x, 0, 0], [s, 0, 0], [[DRUM.r + 0.003, 0], [DRUM.r + 0.003, 0.0030], [DRUM.r - 0.004, 0.0060], [0.0300, 0.0100], [0.0220, 0.0170], [0.0220, 0.0270], [0.0001, 0.0270]], 16),
      ...Array.from({ length: 6 }, (_, i) => rib(0.0060, 0.0050, 0.042, s * (x + 0.0080), 0, 0.047).applyMatrix4(new THREE.Matrix4().makeRotationX((i / 6) * Math.PI * 2 + 0.3))), rod([s * x, py, pz], [s * (x + 0.0160), py, pz], 0.0105, 8),
    ]),
    steel: merged([rod([s * (x + 0.014), py, pz], [s * (x + 0.0330), py, pz], 0.0055, 6), plate([[-0.0065, -0.008], [0.0065, -0.008], [0.0045, 0.062], [-0.0045, 0.062]], 0, 0.0045, 0.0007).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2)).rotateX(-arm + Math.PI / 2 - 0.5).translate(s * (x + 0.0280) - 0.0022, py, pz)]),
  };
}

/** The front wheel's fixed side, local to the axle: the fork's silver lower legs with the spindle through their feet, and the brake with its cable. */
export function buildShepherdFork(wheel: THREE.Object3D, MAT: MatSet, silver: THREE.Material): void {
  const F = AG_FORK;
  const at = (s: number, y: number, ahead = 0): Vec3 => [s * F.x, y - R, forkZ(y) - AG_WHEELS.frontZ + ahead];
  const leg = new THREE.Vector3(...at(1, F.lowerTop)).distanceTo(new THREE.Vector3(...at(1, 0.262)));
  put(merged([1, -1].flatMap((s) => [
    turned(at(s, 0.262), at(s, F.lowerTop), [[0.0001, 0], [0.0170, 0.001], [0.0205, 0.006], [0.0205, 0.040], [0.0225, 0.052], [0.0225, 0.105], [0.0215, 0.115], [0.0225, leg - 0.064], [0.0264, leg - 0.060], [0.0264, leg - 0.050], [0.0180, leg - 0.048], [0.0180, leg]], 11),
    rod([s * (F.x - 0.024), 0, 0.001], [s * (F.x + 0.027), 0, 0.001], 0.0205, 10),
  ])), silver, wheel);
  const brake = brakePlate(1, 2.5);
  put(merged([brake.plate, brake.steel]), MAT.alloy, wheel, 'brakePlate');
  put(merged([rod(at(1, 0.580, -0.0325), at(1, 0.505, -0.0325), 0.0032, 5), rod(at(1, 0.508, -0.0325), [0.0615, 0.037, -0.097], 0.0028, 4), rod([-F.x - 0.034, 0, 0.001], [F.x + 0.040, 0, 0.001], 0.0068, 8), hexBolt([F.x + 0.027, 0, 0.001], [F.x + 0.037, 0, 0.001], 0.0125), hexBolt([-F.x - 0.0265, 0, 0.001], [-F.x - 0.034, 0, 0.001], 0.0125), rod(at(1, 0.500, -0.0245), at(1, 0.512, -0.0245), 0.006, 6)]), MAT.steel, wheel).userData.farOff = true;
}

/** The rear brake's plate with its arm, and the axle through the swing arm's ends: all of it goes up and down with the wheel. */
export function buildShepherdRearHub(wheel: THREE.Object3D, MAT: MatSet): void {
  wheel.userData.wheelSize = { r: R, w: 0.104, cx: 0 }; // its tyre's width, for a job on it: the axle reaches out past it through the swing arm
  const brake = brakePlate(-1, 0.55);
  put(merged([brake.plate, brake.steel]), MAT.alloy, wheel, 'brakePlate');
  put(merged([rod([-0.126, 0, 0], [0.126, 0, 0], 0.0080, 8), ...[1, -1].flatMap((s) => [hexBolt([s * 0.1145, 0, 0], [s * 0.1225, 0, 0], 0.0140), rod([s * 0.057, 0, 0], [s * 0.094, 0, 0], 0.0150, 9)])]), MAT.steel, wheel);
}

// The springs --------------------------------------------------------------------

/** What the springs move besides the wheels: the gaiters, on the bars; the swing arm with the chain's case; and the chain. */
export interface ShepherdSprung { gaiters: THREE.Object3D; arm: THREE.Object3D; chain: THREE.Object3D }

/**
 * Stands what goes with the wheels where the springs have them, each frame as quad.ts has put the wheels: the front wheel back along the fork's slope, so its
 * legs slide up the stanchions, the gaiters squeezed up by as much, and the arm and the chain turned to the back axle. `wheelY` is each wheel's height in
 * the body's frame, the front's first; the bike is drawn with its springs hanging, where this moves nothing.
 */
export function poseShepherdSprings({ gaiters, arm, chain }: ShepherdSprung, front: THREE.Object3D, wheelY: readonly number[]): void {
  const [f, r] = wheelY;
  const up = Math.max(0, f - R); // the fork at full stretch goes no further
  const back = AG_RAKE * up;
  front.position.x -= back * Math.sin(front.rotation.y);
  front.position.z -= back * Math.cos(front.rotation.y);
  const [lo, hi] = AG_FORK.gaiter;
  gaiters.scale.y = Math.max(0.15, (hi - lo - up) / (hi - lo));
  const [pz, py] = AG_SWINGARM.pivot;
  reachAxle(arm, r - R, [py, pz], [R, AG_WHEELS.rearZ]);
  reachAxle(chain, r - R, [AG_CHAIN.front.y, AG_CHAIN.front.z], [R, AG_WHEELS.rearZ]);
}

/** The swing arm's paint, a shade duller than the tubes': a material of its own, so a parked bike's arm isn't merged with its racks and drawn on from far off (world/staticMerge.ts). */
const ARM = (): THREE.Material => paletteMaterial('paintedSteel', { colour: 0x999da0 });

// Frame ------------------------------------------------------------------------

/** A square-section arm from `a` to `b` in the plane at x, `w` through and `h` deep, its edges cut back. */
function beam(x: number, [az, ay]: readonly number[], [bz, by]: readonly number[], w: number, h: number): THREE.BufferGeometry {
  const g = box(w, h, Math.hypot(bz - az, by - ay), 0, 0, 0, 0.005);
  return g.rotateX(-Math.atan2(by - ay, bz - az)).translate(x, (ay + by) / 2, (az + bz) / 2);
}

/** The frame, the bright tubes round the front of the engine, and the swing arm with its case. Returns what the back wheel moves. */
export function addShepherdFrame(root: THREE.Object3D, MAT: MatSet, silver: THREE.Material): Omit<ShepherdSprung, 'gaiters'> {
  const F = AG_FRAME;
  const S = AG_SWINGARM;
  const run = (pts: readonly (readonly number[])[], x: (i: number) => number): Vec3[] => pts.map(([z, y], i): Vec3 => [x(i), y, z]);
  const head = (y: number): Vec3 => [0, y, forkZ(y) - AG_FORK.stem];
  const [pz, py] = S.pivot;
  put(merged([
    rod(head(F.head[0]), head(F.head[1]), 0.0225, 12), ...[F.head[0], F.head[1] - 0.010].map((y) => rod(head(y), head(y + 0.010), 0.0265, 12)),
    bentTube([head(0.890), ...run(F.top.slice(1), () => 0)], 0.0190, { bend: 0.05, steps: 2, radial: 8 }), bentTube([head(0.880), ...run(F.downtube.slice(1), () => 0)], 0.0175, { bend: 0.10, steps: 3, radial: 9 }),
    ...pair([[0.012, 0.706, -0.105], ...run(F.seatRail, (i) => [F.x - 0.010, F.x, 0.060][i])], 0.0110, { bend: 0.05, steps: 2, radial: 6 }),
    ...pair(run(F.seatStay.slice(0, 3), (i) => [0.088, 0.120, 0.124][i]), 0.0120, { bend: 0.05, steps: 2, radial: 6 }), ...[1, -1].map((s) => bentTube(run(F.brace, (i) => s * [0.122, 0.124, s > 0 ? 0.116 : 0.094, F.x][i]), 0.0105, { bend: 0.05, steps: 2, radial: 7 })), // in on the right, behind the silencer
    // The pivot's castings, a plate each side with the arm between them, and the cross tubes.
    ...[1, -1].map((s) => plate([[-0.206, 0.396], [-0.254, 0.392], [-0.264, 0.364], [-0.238, 0.310], [-0.224, 0.262], [-0.198, 0.262], [-0.184, 0.310], [-0.194, 0.370]].map(([z, y]): [number, number] => [-z, y]), s * 0.1235 - 0.004, 0.008, 0.002).rotateY(Math.PI / 2)),
    rod([-0.086, 0.286, -0.216], [0.086, 0.286, -0.216], 0.0110, 8), rod([-0.074, 0.716, -0.440], [0.074, 0.716, -0.440], 0.0095, 7), rod([-0.064, 0.778, -0.840], [0.064, 0.778, -0.840], 0.0085, 7), rod([-0.090, 0.690, -0.133], [0.090, 0.690, -0.133], 0.0100, 7),
    // The engine's plates off the front tube, and its two hangers under the tank.
    ...[1, -1].map((s) => plate([[0.196, 0.500], [0.158, 0.505], [0.092, 0.470], [0.090, 0.430], [0.140, 0.410], [0.176, 0.440]].map(([z, y]): [number, number] => [-z, y]), s * 0.024 - 0.002, 0.004, 0.0008).rotateY(Math.PI / 2)),
    ...[1, -1].map((s) => rod([s * 0.030, 0.755, 0.012], [s * 0.030, 0.690, 0.030], 0.0060, 5)),
    ...[1, -1].flatMap((s) => [rod([s * 0.078, 0.550, -0.182], [s * 0.1195, 0.552, -0.182], 0.0065, 6), rod([s * 0.070, 0.704, -0.260], [s * 0.1265, 0.680, -0.262], 0.0065, 6)]), // the pegs the side covers push on to
    turned([0, AG_SHOCK.top[1], AG_SHOCK.top[0]], [0, AG_SHOCK.bottom[1], AG_SHOCK.bottom[0]], [[0.0160, 0], [0.0290, 0.004], ...Array.from({ length: 5 }, (_, i): [number, number][] => [[0.0290, 0.012 + i * 0.022], [0.0235, 0.022 + i * 0.022]]).flat(), [0.0200, 0.128], [0.0001, 0.130]], 9), // the spring, up under the seat
    rod([-0.030, AG_SHOCK.top[1], AG_SHOCK.top[0]], [0.030, AG_SHOCK.top[1], AG_SHOCK.top[0]], 0.0090, 6),
  ]), MAT.frame, root);

  // The bright tubes round the engine: a loop each side from the front tube's foot out, down and back under it, tied across the front.
  const under: Vec3[] = [[0.018, 0.452, 0.166], [0.090, 0.432, 0.192], [0.112, 0.384, 0.200], [0.104, 0.300, 0.176], [0.084, 0.276, 0.096], [0.064, 0.272, -0.080], [0.066, 0.288, -0.196]];
  put(merged([
    ...pair(under, 0.0090, { bend: 0.045, steps: 2, radial: 7 }), rod([-0.110, 0.372, 0.197], [0.110, 0.372, 0.197], 0.0080, 7), rod([-0.086, 0.278, 0.104], [0.086, 0.278, 0.104], 0.0080, 7), ...pair([[0.040, 0.372, 0.197], [0.030, 0.278, 0.104]], 0.0070, { radial: 6 }),
  ]), silver, root);

  // The swing arm in one keep, with the case on its left, the bellows ahead of that and the black loop that keeps a boot out of the wheel.
  const arm = new THREE.Group();
  arm.userData.keep = true;
  root.add(arm);
  const [bz, by] = S.brace;
  put(merged([
    ...[1, -1].flatMap((s) => [
      beam(s * S.x, [pz - 0.006, py], [-0.625, 0.337], S.w, S.h), beam(s * (S.x - (s > 0 ? 0.004 : 0.013)), [-0.585, 0.355], [bz + 0.050, by + 0.056], S.w * 0.8, 0.036),
      plate([[-0.590, 0.360], [-0.640, 0.372], [-0.692, 0.352], [-0.704, 0.332], [-0.690, 0.318], [-0.600, 0.312]].map(([z, y]): [number, number] => [-z, y]), s * S.x - 0.0060, 0.0120, 0.002).rotateY(Math.PI / 2),
    ]),
    rod([-0.108, py, pz], [0.108, py, pz], 0.0210, 10), rod([-0.100, by, bz], [0.100, by, bz], 0.0130, 8), rod([0, by, bz], [0, 0.630, -0.268], 0.0085, 7), beam(0, [-0.275, 0.366], [-0.290, 0.366], 0.180, 0.040), // the cross that joins the two, ahead of the tyre
    rod([-0.0630, 0.410, -0.584], [-0.088, 0.300, -0.214], 0.0028, 4), // the rod from the brake pedal back to its lever on the drum
  ]), ARM(), arm, 'swingarm');
  const C = AG_CHAIN;
  const face = 0.0880;
  const side = AG_CHAINCASE.map(([z, y]): [number, number] => [-z, y]);
  const pads = ([[-0.470, 0.352, 0.052, 0.170], [-0.545, 0.352, 0.052, 0.176], [-0.690, 0.346, 0.034, 0.110]] as const).map(([z, y, wide, high]) => plate([[-z - wide / 2, y - high / 2], [-z + wide / 2, y - high / 2], [-z + wide / 2, y + high / 2], [-z - wide / 2, y + high / 2]], face - 0.0004, 0.0030, 0.0010).rotateY(Math.PI / 2));
  const guard = put(merged([
    plate(side, 0.0525, face - 0.0525, 0.0070).rotateY(Math.PI / 2), ...pads, turned([face - 0.001, 0.415, -0.390], [1, 0.415, -0.390], [[0.0260, 0], [0.0260, 0.003], [0.0215, 0.0045], [0.0200, 0.0020]], 14),
    ...([[-0.346, 0.300], [-0.500, 0.448], [-0.716, 0.404], [-0.640, 0.246], [-0.420, 0.268]] as const).map(([z, y]) => boltHead([face - 0.002, y, z], [face + 0.0040, y, z], 0.0062)),
  ]), MAT.alloy, arm, 'chainGuard');
  guard.userData.comesOff = true; // no rust patch on it, to be left floating when it comes off (rustyDamage.ts)
  put(merged([turned([face - 0.0010, 0.415, -0.390], [1, 0.415, -0.390], [[0.0205, 0], [0.0205, 0.0020], [0.0001, 0.0026]], 12)]), MAT.rubber, guard); // the plug it is looked at through
  const loop: Vec3[] = [[0.114, 0.352, -0.440], [0.122, 0.262, -0.455], [0.126, 0.238, -0.520], [0.126, 0.206, -0.550], [0.126, 0.204, -0.680], [0.126, 0.240, -0.700], [0.126, 0.284, -0.690], [0.126, 0.286, -0.560], [0.126, 0.252, -0.536], [0.126, 0.222, -0.535]];
  put(merged([
    bentTube(loop, 0.0060, { bend: 0.025, steps: 2, radial: 6 }), rod([0.108, 0.332, -0.590], [0.126, 0.284, -0.590], 0.0055, 5),
    ...[1, -1].flatMap((s) => [boltHead([s * 0.110, 0.352, -0.440], [s * 0.1195, 0.352, -0.440], 0.0085), rod([s * 0.1030, 0.334, -0.696], [s * 0.1030, 0.334, -0.722], 0.0052, 6)]), // and the chain's adjusters
  ]), MAT.frame, arm).userData.farOff = true;
  // The rubber bellows between the engine and the case.
  const folds = Array.from({ length: 9 }, (_, i): [number, number][] => [[0.0395, 0.004 + i * 0.0158], [0.0435, 0.0119 + i * 0.0158]]).flat();
  put(turned([0, 0, 0], [0, 0, -1], [[0.0300, 0], ...folds, [0.0380, 0.1480], [0.0001, 0.1480]], 10).scale(0.40, 2.1, 1).translate(C.x + 0.007, 0.364, -0.192), MAT.rubber, root);
  const drive = buildChainDrive(root, { x: C.x, front: C.front, rear: { y: R, z: AG_WHEELS.rearZ, r: C.rearR }, guard: false, shut: () => guard.visible });
  return { arm, chain: drive.group };
}

/** The rests your boots go on and hers behind, the brake pedal under the right one and the gear pedal ahead of the left. */
export function addShepherdPegs(root: THREE.Object3D, MAT: MatSet): void {
  const toothed = (long: number, wide: number): THREE.BufferGeometry => merged([box(long, 0.0100, wide, 0, -0.004, 0, 0.002), ...[1, -1].flatMap((s) => Array.from({ length: 6 }, (_, i) => rib(0.0050, 0.0080, 0.0040, (i / 5 - 0.5) * (long - 0.010), 0.0040, s * (wide / 2 - 0.0024))))]);
  const P = AG_PEGS;
  const Q = AG_PILLION_PEGS;
  const H = AG_PILLION_HANGER;
  for (const s of [1, -1]) {
    put(toothed(0.082, 0.038), MAT.steel, root, s > 0 ? 'pegLeft' : 'pegRight').position.set(s * P.x, P.y, P.z);
    put(toothed(0.072, 0.030), MAT.steel, root, s > 0 ? 'passengerPegLeft' : 'passengerPegRight').position.set(s * Q.x, Q.y, Q.z);
  }
  put(merged([
    // Yours come out from the frame's foot; hers hang on two arms each side off the tube under the side cover.
    ...pair([[0.072, 0.300, -0.200], [0.118, 0.300, -0.170], [0.142, 0.318, -0.080], [0.166, 0.325, P.z]], 0.0100, { bend: 0.03, steps: 2, radial: 7 }),
    ...[1, -1].flatMap((s) => [...H.arms.map(([[ax, ay, az], [bx, by, bz]]) => rod([s * ax, ay, az], [s * bx, by, bz], H.r, 6)), rod([s * 0.157, Q.y - 0.004, Q.z], [s * 0.176, Q.y - 0.004, Q.z], 0.0110, 7)]),
    // The brake pedal, off its pivot behind your peg, and the gear pedal on its splined shaft.
    bentTube([[-0.078, 0.292, -0.206], [-0.126, 0.276, -0.130], [-0.150, 0.272, -0.020], [-0.158, 0.294, 0.036]], 0.0062, { bend: 0.03, steps: 2, radial: 6 }), box(0.046, 0.0060, 0.026, -0.160, 0.300, 0.044, 0.0014), ...[-0.007, 0.001, 0.009].map((z) => rib(0.042, 0.0026, 0.0028, -0.160, 0.3040, 0.044 + z)),
    rod([0.092, 0.334, -0.108], [0.122, 0.334, -0.108], 0.0110, 8), bentTube([[0.116, 0.334, -0.108], [0.124, 0.322, -0.050], [0.132, 0.302, 0.030], [0.140, 0.298, 0.042]], 0.0056, { bend: 0.02, steps: 2, radial: 6 }),
  ]), MAT.steel, root);
  put(turned([0.134, 0.298, 0.042], [1, 0.298, 0.042], [[0.0001, 0], [0.0090, 0.001], [0.0105, 0.004], [0.0105, 0.036], [0.0080, 0.040], [0.0001, 0.041]], 10), MAT.rubber, root);
  partMark(root, 'brakePedal', -0.160, 0.304, 0.044);
  partMark(root, 'gearPedal', 0.154, 0.298, 0.042);
}

// The stands --------------------------------------------------------------------

/** How long a leg is folded, and which way each lies then and when it is down, from its pivot (the left's; the right's is its mirror image). */
const [PX, PY, PZ] = AG_STAND.pivot;
const FOLDED = new THREE.Vector3(...AG_STAND.folded).sub(new THREE.Vector3(PX, PY, PZ));
const LONG = FOLDED.length();
const PAD = 0.0075; // from the middle of the leg's foot down to the ground

/** The two stands (#2339): a leg on a pivot at each side with a wide flat foot, and its spring. Each is one mesh, drawn along -y from its pivot, and `poseShepherdStands` swings them. */
export function addShepherdStands(root: THREE.Object3D, MAT: MatSet): THREE.Group {
  const stands = new THREE.Group();
  stands.name = 'stand';
  stands.userData.keep = true;
  root.add(stands);
  for (const s of [1, -1]) {
    const leg = new THREE.Group();
    leg.name = s > 0 ? 'standLeft' : 'standRight';
    leg.userData.keep = true;
    leg.position.set(s * PX, PY, PZ);
    stands.add(leg);
    // Its foot lies flat on the ground when it is down, so it stands across the leg at that slope.
    const flat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(s * (AG_STAND.down.x - PX), -0.205, AG_STAND.down.z - PZ).normalize()).invert();
    const foot = strip(new THREE.CylinderGeometry(0.026, 0.030, 0.0080, 10)).scale(1, 1, 1.25).translate(0, -PAD + 0.004, 0).applyQuaternion(flat).translate(0, -LONG, 0);
    put(merged([
      rod([0, 0, 0], [0, -LONG, 0], AG_STAND.r, 7), rod([-0.016, 0, 0], [0.016, 0, 0], 0.0150, 8), foot,
      sweepGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(s * 0.0165, -0.020 - i * 0.0130, 0)), (_t, i) => (i % 2 ? 0.0056 : 0.0036), { radial: 4 }), rod([0, -0.128, 0], [s * 0.0180, -0.124, 0], 0.0030, 4),
    ]), MAT.frame, leg).userData.farOff = true; // not to be made out from across the farm
  }
  poseShepherdStands(stands, 0, [R, R]);
  return stands;
}

const [_way, _from] = [new THREE.Vector3(), new THREE.Vector3(0, -1, 0)];
/**
 * Swings the stands: `down` 0 folded back along the arm to 1 down, `wheelY` each wheel's height in the body's frame, the front's first. Their feet stand on the
 * line the tyres do, so a leg is drawn shorter down than folded, and it never goes into the ground on its way.
 */
export function poseShepherdStands(stands: THREE.Object3D, down: number, wheelY: readonly number[]): void {
  const { frontZ, rearZ } = AG_WHEELS;
  const { x, z } = AG_STAND.down;
  const ground = THREE.MathUtils.lerp(wheelY[1], wheelY[0], (z - rearZ) / (frontZ - rearZ)) - R + PAD;
  const [outX, outY, outZ] = [x - PX, ground - PY, z - PZ];
  const long = Math.hypot(outX, outY, outZ);
  stands.children.forEach((leg, i) => {
    const s = i === 0 ? 1 : -1;
    _way.set(s * THREE.MathUtils.lerp(FOLDED.x / LONG, outX / long, down), THREE.MathUtils.lerp(FOLDED.y / LONG, outY / long, down), THREE.MathUtils.lerp(FOLDED.z / LONG, outZ / long, down)).normalize();
    leg.quaternion.setFromUnitVectors(_from, _way);
    const reach = _way.y < 0 ? outY / _way.y : Infinity; // as far as the ground, that way
    leg.scale.set(1, Math.min(THREE.MathUtils.lerp(LONG, long, down), reach) / LONG, 1);
  });
}
