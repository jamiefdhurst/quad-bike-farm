import * as THREE from 'three';
import { bentTube, lathe, mergeStatic, rod, sweepGeometry } from './quadGeometry.ts';
import { box, merged, pair, put, strip } from './quadPieces.ts';
import { hexBolt, plate, rib, turned } from './barPieces.ts';
import { partMark } from './partMarks.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { treadTyre } from './detail/tread.ts';
import { buildChainDrive } from './detail/chainDrive.ts';
import { forkZ, PLOVER_BRAKE_WIRE, PLOVER_CHAIN, PLOVER_FORK, PLOVER_FRAME, PLOVER_PEGS, PLOVER_PLUNGER, PLOVER_RAKE, PLOVER_SADDLE_SPRING, PLOVER_STAND, PLOVER_STEM, PLOVER_WHEELS } from './ploverBody.ts';

// What the old bike rolls on (#2340), off photos of a real one: spoked wheels with green rims and small drum brakes, the fork's lower legs, the loop of green
// tube with its sprung back end, the pedals, the stand and how it swings, and what moves with the springs.

const R = PLOVER_WHEELS.radius;

// Wheels -----------------------------------------------------------------------

let shared: THREE.BufferGeometry | undefined;
const tyre = (): THREE.BufferGeometry => (shared ??= treadTyre('roadster', { radius: R, width: PLOVER_WHEELS.width, rimR: PLOVER_WHEELS.rim - 0.0075, segments: 28, open: true }));
/** The drum: how far round, and where its open side is shut by the brake plate. */
const DRUM = { r: 0.080, half: 0.026 } as const;

/** The tyre, the green rim laced to a small drum with its flanges: all of it turns with the wheel, in `spin`. */
export function buildPloverSpin(spin: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const rim = PLOVER_WHEELS.rim;
  put(tyre(), MAT.rubber, spin);
  const face: [number, number][] = [[rim + 0.0045, 0.0322], [rim + 0.0010, 0.0335], [rim - 0.0070, 0.0290], [rim - 0.0115, 0], [rim - 0.0070, -0.0290], [rim + 0.0010, -0.0335], [rim + 0.0045, -0.0322]];
  put(strip(lathe(face, 28).rotateZ(-Math.PI / 2)), paint, spin);
  // Its spokes run from the drum's flange on one side and the small hub's on the other, half of them each way round.
  const spokes: THREE.BufferGeometry[] = [];
  const n = 18;
  for (const s of [-1, 1]) {
    const r = s > 0 ? DRUM.r + 0.004 : 0.036;
    for (let i = 0; i < n; i++) {
      const a = ((i + (s > 0 ? 0.5 : 0)) / n) * Math.PI * 2;
      const b = a + (i % 2 ? 0.40 : -0.40) * (s > 0 ? 0.8 : 1.4);
      spokes.push(rod([s * 0.0285, Math.sin(a) * r, Math.cos(a) * r], [s * 0.003, Math.sin(b) * (rim - 0.0085), Math.cos(b) * (rim - 0.0085)], 0.0013, 3));
    }
  }
  put(merged(spokes), MAT.steel, spin).userData.farOff = true;
  const D = DRUM;
  put(turned([D.half + 0.004, 0, 0], [-1, 0, 0], [[D.r - 0.004, 0], [D.r + 0.008, 0.002], [D.r + 0.008, 0.005], [D.r, 0.007], [D.r, 0.030], [D.r - 0.012, 0.036], [0.0240, 0.042], [0.0240, 0.056], [0.0400, 0.057], [0.0400, 0.060], [0.0060, 0.061]], 16), paint, spin);
  mergeStatic(spin);
}

/** The front wheel's fixed side, local to the axle: the fork's lower legs with their lugs, the axle, and the brake's plate with its arm and the strap that holds it. */
export function buildPloverFork(wheel: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const F = PLOVER_FORK;
  const at = (s: number, y: number): Vec3 => [s * F.x, y - R, forkZ(y) - PLOVER_WHEELS.frontZ];
  put(merged([
    ...[1, -1].map((s) => rod(at(s, 0.318), at(s, F.lowerTop), 0.0118, 10)), rod([-F.x - 0.020, 0, 0], [F.x + 0.020, 0, 0], 0.0070, 10),
    ...[1, -1].map((s) => hexBolt([s * (F.x + 0.010), 0, 0], [s * (F.x + 0.0225), 0, 0], 0.0110)),
  ]), MAT.steel, wheel);
  put(merged([1, -1].flatMap((s) => [
    turned(at(s, 0.292), at(s, 0.4), [[0.0001, 0], [0.0120, 0.002], [0.0165, 0.010], [0.0165, 0.040], [0.0150, 0.052], [0.0150, 0.066], [0.0120, 0.069]], 10), box(0.026, 0.030, 0.034, s * F.x, 0, 0.002, 0.004), hexBolt([s * F.x, -0.004, -0.014], [s * F.x, -0.004, -0.026], 0.0062),
  ])), paint, wheel);
  put(turned([0.0315, 0, 0], [1, 0, 0], [[0.0001, 0], [DRUM.r - 0.001, 0], [DRUM.r - 0.001, 0.0025], [DRUM.r - 0.014, 0.0060], [0.0220, 0.0085], [0.0180, 0.0200], [0.0001, 0.0200]], 16), paint, wheel);
  const wire = ([x, y, z]: Vec3): Vec3 => [x, y - R, z - PLOVER_WHEELS.frontZ];
  put(merged([
    // The arm the cable pulls, on its spindle, and the strap from the plate to the leg.
    rod([0.030, 0.046, -0.036], [0.0480, 0.046, -0.036], 0.0055, 8), plate([[-0.0060, -0.006], [0.0060, -0.006], [0.0042, 0.056], [-0.0042, 0.056]], 0, 0.0040, 0.0006).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2)).rotateX(-0.55).translate(0.0440, 0.046, -0.036),
    hexBolt([0.036, 0.050, 0.030], [0.046, 0.050, 0.030], 0.0060), bentTube([[0.043, 0.050, 0.030], [0.050, 0.066, 0.000], at(1, 0.378)], 0.0042, { bend: 0.02, steps: 2, radial: 6 }),
    rod(wire(PLOVER_BRAKE_WIRE.arm), wire(PLOVER_BRAKE_WIRE.top), 0.0016, 4), // the brake's bare wire, along the fork's slope so it slides up its cable as the wheel rises
  ]), MAT.steel, wheel).userData.farOff = true;
}

/** The rear brake's plate with its arm, the axle, and the two lugs that hold it to the sliding columns: all of it goes up and down with the wheel. */
export function buildPloverRearBrake(wheel: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  wheel.userData.wheelSize = { r: R, w: 0.075, cx: 0 }; // its hub's width, for a job on the drum: the axle and its lugs reach out past it to the columns
  const P = PLOVER_PLUNGER;
  const ahead = P.z - PLOVER_WHEELS.rearZ;
  put(merged([
    rod([-0.104, 0, 0], [0.104, 0, 0], 0.0075, 10), ...[1, -1].flatMap((s) => [hexBolt([s * 0.092, 0, 0], [s * 0.108, 0, 0], 0.0115), rod([s * 0.030, 0, 0], [s * 0.068, 0, 0], 0.0150, 10)]),
    rod([-0.036, -0.044, 0.030], [-0.0540, -0.044, 0.030], 0.0055, 8), plate([[-0.0060, -0.006], [0.0060, -0.006], [0.0042, 0.058], [-0.0042, 0.058]], 0, 0.0040, 0.0006).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2)).rotateX(Math.PI - 0.30).translate(-0.0530, -0.044, 0.030),
  ]), MAT.steel, wheel);
  put(merged([
    turned([-0.0375, 0, 0], [-1, 0, 0], [[0.0001, 0], [DRUM.r - 0.006, 0], [DRUM.r - 0.006, 0.0025], [DRUM.r - 0.020, 0.0060], [0.0200, 0.0080], [0.0200, 0.0160], [0.0001, 0.0160]], 16),
    ...[1, -1].map((s) => plate([[-0.020, -0.020], [ahead + 0.004, -0.036], [ahead + 0.017, -0.034], [ahead + 0.017, 0.034], [ahead + 0.004, 0.036], [-0.020, 0.020], [-0.030, 0.008], [-0.030, -0.008]].map(([z, y]): [number, number] => [-z, y]), s * P.x - 0.0080, 0.0160, 0.003).rotateY(Math.PI / 2)),
  ]), paint, wheel, 'brakePlate');
}

// The springs --------------------------------------------------------------------

/** What the springs move besides the wheels: the gaiters, on the bars, the chain with its guard, hung from the gearbox, and the back brake's rod. */
export interface PloverSprung { gaiters: THREE.Object3D; chain: THREE.Object3D; guard: THREE.Object3D; brakeRod: THREE.Object3D }

/** Where the back brake's rod starts, behind the frame's cross tube, and the end of the brake's arm it pulls, with the springs hanging. */
const BRAKE_ROD = { x: -0.0535, from: [0.180, -0.335], to: [0.2135, -0.6085] } as const;

/** Turns `part` about [y, z] (the engine's sprocket) so that it reaches to `end` (the back axle) where the springs have the wheel, a little longer or shorter as our wheel goes straight up and down. */
function reachAxle(part: THREE.Object3D, axleY: number, [y, z]: readonly [number, number] = [PLOVER_CHAIN.front.y, PLOVER_CHAIN.front.z], end: readonly [number, number] = [R, PLOVER_WHEELS.rearZ]): void {
  const [dz, was, now] = [z - end[1], end[0] - y, end[0] + axleY - R - y];
  const turn = Math.atan2(now, dz) - Math.atan2(was, dz);
  const long = Math.hypot(now, dz) / Math.hypot(was, dz);
  part.rotation.x = turn;
  part.scale.set(1, long, long);
  part.position.set(0, y - long * (y * Math.cos(turn) - z * Math.sin(turn)), z - long * (y * Math.sin(turn) + z * Math.cos(turn)));
}

/**
 * Stands what goes with the wheels where the springs have them (#2340), each frame as quad.ts has put the wheels: the front wheel back along the fork's slope,
 * so its legs slide up into the shrouds, the gaiters squeezed up by as much, and the chain on its sprocket. `wheelY` is each wheel's height in the body's
 * frame, the front's first; the bike is drawn with its springs hanging, where this moves nothing.
 */
export function posePloverSprings({ gaiters, chain, guard, brakeRod }: PloverSprung, front: THREE.Object3D, wheelY: readonly number[]): void {
  const [f, r] = wheelY;
  const up = f - R;
  const back = PLOVER_RAKE * up;
  front.position.x -= back * Math.sin(front.rotation.y);
  front.position.z -= back * Math.cos(front.rotation.y);
  const [lo, hi] = PLOVER_FORK.gaiter;
  gaiters.scale.y = Math.max(0.15, (hi - lo - up) / (hi - lo));
  reachAxle(chain, r);
  reachAxle(guard, r);
  reachAxle(brakeRod, r, BRAKE_ROD.from, BRAKE_ROD.to);
}

/** A saddle spring's wire, hanging `long` from the origin: five turns, six sides to a turn. */
const coil = (long: number, r: number): THREE.BufferGeometry => sweepGeometry(
  Array.from({ length: 31 }, (_, i) => new THREE.Vector3(Math.cos((i / 6) * Math.PI * 2) * r, (-i / 30) * long, Math.sin((i / 6) * Math.PI * 2) * r)), 0.0038, { radial: 4, caps: false });

// Frame ------------------------------------------------------------------------

/** The loop of tube, the sprung back end's columns, the springs under the saddle, and the chain in its guard. Returns what the back wheel moves. */
export function addPloverFrame(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): { chain: THREE.Object3D; guard: THREE.Object3D } {
  const F = PLOVER_FRAME;
  const P = PLOVER_PLUNGER;
  const run = (pts: readonly (readonly number[])[], x: (i: number) => number): Vec3[] => pts.map(([z, y], i): Vec3 => [x(i), y, z]);
  const head = (y: number): Vec3 => [0, y, forkZ(y) - PLOVER_STEM];
  const columns = [1, -1].flatMap((s) => [
    turned([s * P.x, P.y0, P.z], [s * P.x, 1, P.z], [[0.0001, 0], [0.0165, 0.001], [0.0165, 0.034], [P.r, 0.036], [P.r, 0.092], [0.0130, 0.093], [0.0130, 0.140], [P.r, 0.141], [P.r, 0.196], [0.0165, 0.198], [0.0165, 0.222], [0.0090, 0.224], [0.0001, 0.230]], 9),
  ]);
  const mount = (z: number, y: number, w: number, h: number): THREE.BufferGeometry[] => [1, -1].map((s) => rib(0.005, h, w, s * 0.0745, y, z));
  put(merged([
    rod(head(F.head[0]), head(F.head[1]), 0.0215, 12), ...[F.head[0], F.head[1] - 0.012].map((y) => rod(head(y), head(y + 0.012), 0.0245, 12)),
    bentTube([head(0.822), ...run(F.top.slice(1), () => 0)], 0.0150, { bend: 0.05, steps: 3 }), bentTube([head(0.786), ...run(F.downtube.slice(1), () => 0)], 0.0145, { bend: 0.10, steps: 4 }),
    ...pair(run(F.seatStay.slice(0, 3), (i) => [0.012, F.x + 0.006, P.x - 0.0055][i]), 0.0105, { bend: 0.05, steps: 2 }),
    ...pair(run(F.cradle.slice(0, 6), (i) => [0.006, 0.036, F.x, F.x, 0.070, P.x][i]), 0.0110, { bend: 0.06, steps: 2, radial: 7 }),
    bentTube(run(F.post, () => 0), 0.0110, { bend: 0.03, steps: 2 }), rod([-0.066, 0.532, -0.262], [0.066, 0.532, -0.262], 0.0085, 8), rod([-F.x, 0.202, -0.292], [F.x, 0.202, -0.292], 0.0090, 8), rod([-F.x, 0.205, 0.010], [F.x, 0.205, 0.010], 0.0080, 8),
    // The engine's two plates off the front tube, the saddle's lugs at the bend with the bar the springs stand on, and the casting at each column's foot and head.
    ...[1, -1].map((s) => plate([[0.166, 0.392], [0.134, 0.380], [0.086, 0.348], [0.092, 0.312], [0.130, 0.300], [0.156, 0.330]].map(([z, y]): [number, number] => [-z, y]), s * 0.018 - 0.002, 0.004, 0.0008).rotateY(Math.PI / 2)),
    ...mount(PLOVER_SADDLE_SPRING.z - 0.004, 0.517, 0.038, 0.046), rod([-0.105, PLOVER_SADDLE_SPRING.y0 - 0.005, PLOVER_SADDLE_SPRING.z], [0.105, PLOVER_SADDLE_SPRING.y0 - 0.005, PLOVER_SADDLE_SPRING.z], 0.0070, 8),
    ...columns,
    ...[1, -1].map((s) => plate([[-0.612, 0.206], [-0.560, 0.208], [-0.500, 0.216], [-0.500, 0.236], [-0.560, 0.262], [-0.600, 0.262]].map(([z, y]): [number, number] => [-z, y]), s * 0.0770 - 0.0040, 0.0080, 0.002).rotateY(Math.PI / 2)),
    // The strap the mudguard's foot is bolted to, off the strut, and one under the saddle's bar.
    rib(0.034, 0.022, 0.016, 0, 0.300, -0.300), rib(0.090, 0.004, 0.044, 0, 0.555, -0.352), rib(0.030, 0.026, 0.004, 0, 0.545, -0.334),
    rod([0, 0.610, -0.090], [0, 0.640, -0.112], 0.0100, 8), // the peg the saddle's nose hinges on
  ]), paint, root);
  const S = PLOVER_SADDLE_SPRING;
  for (const s of [1, -1]) put(coil(S.y1 - S.y0, S.r), MAT.frame, root).position.set(s * S.x, S.y1, S.z);
  put(merged([1, -1].flatMap((s) => [rod([s * S.x, S.y0 - 0.010, S.z], [s * S.x, S.y0 + 0.004, S.z], 0.0230, 8), rod([s * S.x, S.y1 - 0.004, S.z], [s * S.x, S.y1 + 0.010, S.z], 0.0230, 9)])), MAT.frame, root);
  put(merged([1, -1].flatMap((s) => [hexBolt([s * 0.076, 0.517, -0.338], [s * 0.0850, 0.517, -0.338], 0.0085), hexBolt([s * 0.016, 0.344, 0.112], [s * 0.028, 0.344, 0.112], 0.0085)])), MAT.steel, root).userData.farOff = true;
  const C = PLOVER_CHAIN;
  const drive = buildChainDrive(root, { x: C.x, front: C.front, rear: { y: R, z: PLOVER_WHEELS.rearZ, r: C.rearR }, guard: false }); // its own guard is named below
  // The guard, a green pressing over the top run with its edge turned in, from behind the engine to past the axle.
  const guard = new THREE.Group();
  guard.userData.keep = true;
  root.add(guard);
  const side: [number, number][] = [[-0.060, 0.366], [-0.050, 0.382], [-0.100, 0.392], [-0.200, 0.408], [-0.320, 0.424], [-0.460, 0.434], [-0.600, 0.424], [-0.700, 0.402], [-0.742, 0.384], [-0.736, 0.374], [-0.640, 0.380], [-0.460, 0.374], [-0.300, 0.364], [-0.150, 0.352]];
  const top = side.slice(1, 9);
  put(merged([
    plate(side.map(([z, y]): [number, number] => [-z, y]), 0.0720, 0.0026, 0.0008).rotateY(Math.PI / 2),
    ...top.slice(1).map(([z, y], i) => { const [z0, y0] = top[i]; const g = new THREE.PlaneGeometry(0.0210, Math.hypot(z - z0, y - y0) + 0.002).rotateX(-Math.PI / 2); return strip(merged([g, g.clone().rotateZ(Math.PI)])).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.atan2(y - y0, z0 - z)).setPosition(0.0625, (y + y0) / 2 - 0.0008, (z + z0) / 2)); }),
  ]), paint, guard, 'chainGuard');
  return { chain: drive.group, guard };
}

/** The rests your boots go on, with the brake pedal under the left one and the gear pedal ahead of the right, and the bar the stand turns on. Returns the back brake's rod, which goes with the wheel. */
export function addPloverPegs(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): THREE.Object3D {
  const P = PLOVER_PEGS;
  const rubber = (s: number): THREE.BufferGeometry => {
    const half = P.long / 2;
    const ribs = Array.from({ length: 8 }, (_, i) => rib(P.long - 0.016, 0.0022, 0.0022, 0, P.r, 0).applyMatrix4(new THREE.Matrix4().makeRotationX((i / 8) * Math.PI * 2)));
    return merged([turned([-s * half, 0, 0], [s, 0, 0], [[0.0001, 0], [P.r - 0.001, 0], [P.r, 0.003], [P.r, P.long - 0.010], [P.r + 0.0022, P.long - 0.008], [P.r + 0.0015, P.long - 0.002], [0.0001, P.long]], 10), ...ribs]);
  };
  for (const s of [1, -1]) put(rubber(s), MAT.rubber, root, s > 0 ? 'pegLeft' : 'pegRight').position.set(s * P.x, P.y, P.z);
  // The bar they are on comes down each side to the frame's lower tube, ahead of the gearbox's end.
  const arm: Vec3[] = [[0.052, 0.206, P.z], [0.098, 0.208, P.z], [0.118, P.y - 0.014, P.z], [0.150, P.y, P.z]];
  put(merged([...pair(arm, 0.0085, { bend: 0.024, steps: 2, radial: 7 }), ...[1, -1].map((s) => rod([s * 0.040, 0.206, P.z], [s * 0.068, 0.206, P.z], 0.0160, 12))]), paint, root);
  // The brake pedal on the left: off its pivot on the frame, forward under your boot to a broad ribbed pad, and back to the rod for the brake.
  put(merged([
    rod([0.056, 0.206, -0.036], [0.088, 0.206, -0.036], 0.0125, 12), bentTube([[0.082, 0.206, -0.036], [0.110, 0.204, -0.012], [0.152, 0.226, 0.024], [0.160, 0.236, 0.046]], 0.0068, { bend: 0.03, steps: 2, radial: 6 }),
    box(0.050, 0.0060, 0.030, 0.163, 0.243, 0.050, 0.0016), ...[-0.0090, 0, 0.0090].map((z) => rib(0.046, 0.0026, 0.0030, 0.163, 0.2470, 0.050 + z)),
  ]), MAT.steel, root);
  partMark(root, 'brakePedal', 0.163, 0.247, 0.050);
  put(merged([rod([0.0820, 0.206, -0.036], [0.0820, 0.180, -0.040], 0.0050, 7), rod([0.0820, 0.183, -0.040], [0.0600, 0.180, -0.290], 0.0024, 5), rod([0.0600, 0.180, -0.290], [BRAKE_ROD.x, ...BRAKE_ROD.from], 0.0024, 5), rod([BRAKE_ROD.x - 0.004, ...BRAKE_ROD.from], [BRAKE_ROD.x + 0.006, ...BRAKE_ROD.from], 0.0052, 7)]), MAT.steel, root).userData.farOff = true;
  const brakeRod = new THREE.Group();
  brakeRod.userData.keep = true;
  root.add(brakeRod);
  put(merged([rod([BRAKE_ROD.x, ...BRAKE_ROD.from], [BRAKE_ROD.x, ...BRAKE_ROD.to], 0.0024, 5), rod([BRAKE_ROD.x - 0.0055, ...BRAKE_ROD.to], [BRAKE_ROD.x + 0.0055, ...BRAKE_ROD.to], 0.0050, 7)]), MAT.steel, brakeRod).userData.farOff = true;
  // The gear pedal on the right, on the shaft round the kickstart's, down inside your boot and out to a round rubber.
  put(merged([
    turned([-0.112, 0.307, -0.154], [-1, 0.307, -0.154], [[0.0125, 0], [0.0125, 0.020], [0.0001, 0.022]], 10),
    bentTube([[-0.126, 0.307, -0.154], [-0.1285, 0.286, -0.100], [-0.1300, 0.272, -0.050], [-0.150, 0.264, -0.004], [-0.172, 0.262, 0.020]], 0.0058, { bend: 0.03, steps: 2, radial: 6 }),
  ]), MAT.steel, root);
  partMark(root, 'gearPedal', -0.184, 0.262, 0.020);
  put(turned([-0.166, 0.262, 0.020], [-1, 0.262, 0.020], [[0.0001, 0], [0.0095, 0.001], [0.0110, 0.005], [0.0110, 0.032], [0.0085, 0.036], [0.0001, 0.037]], 12), MAT.rubber, root);
  put(rod([-0.066, PLOVER_STAND.y, PLOVER_STAND.z], [0.066, PLOVER_STAND.y, PLOVER_STAND.z], 0.0125, 6), paint, root); // the stand's pivot, across under the lower tubes
  return brakeRod;
}

/**
 * The centre stand (#2340): two legs with a foot curled out at the end of each, the bar across them, and the black spring by the left one. It is one mesh, the
 * spring black by its shades (`blackenStandSpring`), so it costs one draw call. It is drawn folded, and `posePloverStand` swings it on its pivot.
 */
export function addPloverStand(root: THREE.Object3D, paint: THREE.Material): THREE.Group {
  const S = PLOVER_STAND;
  const stand = new THREE.Group();
  stand.name = 'stand';
  stand.userData.keep = true;
  stand.position.set(0, S.y, S.z);
  stand.rotation.x = S.up;
  root.add(stand);
  const leg: Vec3[] = [[0.050, 0, 0], [0.076, -S.long * 0.62, 0], [0.082, -S.long, 0], [S.foot, -S.long, 0]];
  const bar = S.long * 0.60;
  const spring = [rod([0.036, -0.006, 0.004], [0.046, -bar, 0.004], 0.0018, 3), sweepGeometry(Array.from({ length: 11 }, (_, i) => new THREE.Vector3(0.0375 + 0.00065 * i, -0.018 - ((bar - 0.030) * i) / 10, 0.004)), (_t, i) => (i % 2 ? 0.0070 : 0.0046), { radial: 5 })]; // its coils, as rings
  const mesh = put(merged([...pair(leg, S.r, { bend: 0.020, steps: 2, radial: 7 }), rod([-0.075, -bar, 0], [0.075, -bar, 0], 0.0085, 6), ...spring]), paint, stand);
  mesh.userData.spring = merged(spring).attributes.position.count; // the last of its points
  mesh.userData.farOff = true; // not to be made out from across the farm
  return stand;
}

/** Blackens the stand's spring and dirties its legs, the lowest thing on the bike, after its paint has had its shades (ageBike). */
export function blackenStandSpring(stand: THREE.Object3D): void {
  for (const o of stand.children) {
    if (!(o instanceof THREE.Mesh)) continue;
    const { color, position } = o.geometry.attributes;
    const from = color.count - o.userData.spring;
    for (let i = 0; i < color.count; i++) {
      if (i >= from) color.setXYZ(i, 0.10, 0.09, 0.10);
      else {
        const low = THREE.MathUtils.smoothstep(-position.getY(i) / PLOVER_STAND.long, 0.1, 1); // muddier down to the feet, worn to dull steel there
        color.setXYZ(i, color.getX(i) * (0.80 - 0.18 * low), color.getY(i) * (0.76 - 0.36 * low), color.getZ(i) * (0.72 - 0.22 * low));
      }
    }
  }
}

/**
 * Swings the stand: `down` 0 folded to 1 down, `wheelY` each wheel's height in the body's frame, the front's first. Its feet stand on the line the tyres do.
 * The real one lifts the bike as it goes over; ours doesn't rise, so the legs are drawn a little shorter on their way past upright and never go into the ground.
 */
export function posePloverStand(stand: THREE.Object3D, down: number, wheelY: readonly number[]): void {
  const S = PLOVER_STAND;
  const turn = THREE.MathUtils.lerp(S.up, -S.lean, down);
  const { frontZ, rearZ } = PLOVER_WHEELS;
  const ground = THREE.MathUtils.lerp(wheelY[1], wheelY[0], (S.z - rearZ) / (frontZ - rearZ)) - R;
  const reach = S.long * Math.max(0, Math.cos(turn)) + S.r; // how far under its pivot it comes
  const fit = THREE.MathUtils.clamp((S.y - ground) / reach, 0.6, 1 + 0.6 * down); // down, it follows the springs and the ground; with them hanging, as in its ad's picture, it is as long as the real one
  stand.rotation.x = turn;
  stand.scale.set(1, fit, fit);
}
