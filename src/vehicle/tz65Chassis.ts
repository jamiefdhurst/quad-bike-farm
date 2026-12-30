import * as THREE from 'three';
import { bentTube, lathe, mergeStatic, rod, sweepGeometry } from './quadGeometry.ts';
import { box, flipX, merged, pair, put, strip } from './quadPieces.ts';
import { hexBolt, plate, rib, turned } from './barPieces.ts';
import { fairNet, otherSide, thinPanel } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { piercedSheet, roundHole, toothedPeg } from './detail/sports.ts';
import { treadTyre } from './detail/tread.ts';
import { buildChainDrive } from './detail/chainDrive.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { headZ, legZ, TZ_CHAIN, TZ_ENGINE, TZ_FORK, TZ_FRAME, TZ_PEGS, TZ_RAKE, TZ_SHOCK, TZ_SWINGARM, TZ_WHEELS } from './tz65Body.ts';

// What the mini moto rolls on (#2338), off photos of a real one: wire wheels with blue rims and wave discs, the fork's chrome lower legs in their white
// guards, a black tube frame with an alloy swingarm and rear subframe, the shock with its bottle, and the pegs with the pedals by them.

const R = TZ_WHEELS.radius;
/** The fork's upper tubes and the chain's sort of gold, and the rims' blue: shared stuffs, so every mini moto has the one of each. */
export const tzGold = (): THREE.Material => paletteMaterial('castIron', { colour: 0xb8862c });
const rimBlue = (): THREE.Material => paletteMaterial('castIron', { colour: 0x2a62d8 });

// Wheels -----------------------------------------------------------------------

const tyres: { f?: THREE.BufferGeometry; r?: THREE.BufferGeometry } = {};
const tyre = (front: boolean) => (tyres[front ? 'f' : 'r'] ??= treadTyre('knobbly', {
  radius: R, width: front ? TZ_WHEELS.front : TZ_WHEELS.rear, rimR: front ? TZ_WHEELS.rimFront : TZ_WHEELS.rimRear, count: 24, segments: 32, open: true,
}));
/** How far out the discs are: the front one on the left, the back one on the right. */
const DISC = { front: { x: 0.043, r: 0.098 }, rear: { x: -0.046, r: 0.086 } } as const;

/** The tyre, the blue rim with its wire spokes, the hub between its flanges and the wave disc: all of it turns with the wheel, in `spin`. */
export function buildTzSpin(spin: THREE.Object3D, MAT: MatSet, front: boolean): void {
  const rimR = front ? TZ_WHEELS.rimFront : TZ_WHEELS.rimRear;
  const half = front ? 0.0290 : 0.0350; // out to the bead of our tyres, which are wider than the real one's
  put(tyre(front), MAT.rubber, spin);
  // The rim: a lip each side over the tyre's bead, down to the well the spokes are laced in.
  const face: [number, number][] = [[rimR + 0.0060, -half - 0.002], [rimR - 0.0040, -half * 0.5], [rimR - 0.0040, half * 0.5], [rimR + 0.0060, half + 0.002], [rimR - 0.0020, half + 0.0015], [rimR - 0.0090, 0], [rimR - 0.0020, -half - 0.0015], [rimR + 0.0060, -half - 0.002]];
  put(strip(lathe(face, 24).rotateZ(-Math.PI / 2)), rimBlue(), spin);
  const n = 13;
  const spokes: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const a = ((i + (s > 0 ? 0.5 : 0)) / n) * Math.PI * 2;
      const b = a + (i % 2 ? 0.52 : -0.52);
      const [flange, out] = [front ? 0.026 : 0.031, rimR - 0.0070];
      const at = (r: number, x: number): Vec3 => [s * x, Math.sin(b) * r, Math.cos(b) * r];
      spokes.push(rod([s * flange, Math.sin(a) * 0.033, Math.cos(a) * 0.033], at(out, 0.005), 0.0018, 3));
    }
  }
  put(merged(spokes), MAT.chrome, spin).userData.farOff = true;
  const w = front ? 0.0300 : 0.0350;
  put(turned([-w, 0, 0], [w, 0, 0], [[0.0120, 0], [0.0390, 0.0002], [0.0390, 0.0048], [0.0210, 0.0100], [0.0180, w], [0.0210, 2 * w - 0.0100], [0.0390, 2 * w - 0.0048], [0.0390, 2 * w - 0.0002], [0.0120, 2 * w]], 16), MAT.alloy, spin);
  const D = front ? DISC.front : DISC.rear;
  // The disc: ten waves round a thin bright ring drilled right through, on six slim arms from its carrier, with the spokes to be seen between them.
  const round = (r: number, a: number): [number, number] => [Math.cos(a) * D.r * r, Math.sin(a) * D.r * r];
  const wave = Array.from({ length: 40 }, (_, i) => round(i % 4 < 2 ? 1 : 0.94, (i / 40) * Math.PI * 2));
  const between = Array.from({ length: 6 }, (_, i) => [[-0.40, 0.36], [0, 0.40], [0.40, 0.36], [0.47, 0.70], [0.16, 0.73], [-0.16, 0.73], [-0.43, 0.70]].map(([t, r]) => round(r, (i / 6) * Math.PI * 2 + t)));
  const drilled = Array.from({ length: 12 }, (_, i) => { const [x, y] = round(i % 2 ? 0.86 : 0.81, ((i + 0.5) / 12) * Math.PI * 2); return roundHole(x, y, 0.0046, 5); });
  put(piercedSheet(wave, [...between, ...drilled], 0.0026).translate(0, 0, -0.0013).rotateY(Math.PI / 2).translate(D.x, 0, 0), MAT.alloy, spin);
  put(rod([0, 0, 0], [D.x, 0, 0], 0.0330, 12), MAT.alloy, spin); // the hub's boss out to the disc
  if (!front) put(merged([rod([0.030, 0, 0], [TZ_CHAIN.x, 0, 0], 0.0330, 14), ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return hexBolt([TZ_CHAIN.x - 0.006, Math.sin(a) * 0.046, Math.cos(a) * 0.046], [TZ_CHAIN.x + 0.007, Math.sin(a) * 0.046, Math.cos(a) * 0.046], 0.0050); })]), MAT.engineDark, spin); // the sprocket's carrier and bolts
  mergeStatic(spin);
}

/** The guard's width round its leg at height y, clear of the gold tube's end inside it all the way up, as that slides down in it. */
const guardRow = (y: number, w: number): Vec3[] => {
  const z = legZ(y);
  return [[TZ_FORK.x - 0.030, y - R, z + 0.006 - TZ_WHEELS.frontZ], [TZ_FORK.x - 0.018, y - R, z + 0.032 - TZ_WHEELS.frontZ], [TZ_FORK.x + 0.018, y - R, z + 0.034 - TZ_WHEELS.frontZ], [TZ_FORK.x + 0.033, y - R, z + 0.012 - TZ_WHEELS.frontZ], [TZ_FORK.x + 0.033, y - R, z - w - TZ_WHEELS.frontZ]];
};

/** The front wheel's fixed side: the chrome lower legs with the axle's lugs ahead of them, their white guards, and the caliper behind the left leg. Local to the axle. */
export function buildTzFork(wheel: THREE.Object3D, MAT: MatSet, white: THREE.Material): void {
  const F = TZ_FORK;
  const at = (s: number, y: number): Vec3 => [s * F.x, y - R, legZ(y) - TZ_WHEELS.frontZ];
  put(merged([1, -1].map((s) => rod(at(s, 0.225), at(s, F.lowerTop), 0.0165, 10))), MAT.chrome, wheel);
  // The lugs the axle goes through, cast round the legs' feet, with its nut and the pinch bolts.
  put(merged([1, -1].flatMap((s) => [
    rod(at(s, 0.196), at(s, 0.262), 0.0215, 12), rod([s * (F.x - 0.018), 0, 0], [s * (F.x + 0.020), 0, 0], 0.0195, 12), box(0.030, 0.030, 0.030, s * F.x, -0.002, -0.014, 0.004),
  ])), MAT.alloy, wheel);
  put(merged([rod([-F.x - 0.026, 0, 0], [F.x + 0.026, 0, 0], 0.0085, 10), hexBolt([F.x + 0.018, 0, 0], [F.x + 0.030, 0, 0], 0.0125), hexBolt([-F.x - 0.018, 0, 0], [-F.x - 0.028, 0, 0], 0.0125)]), MAT.engineDark, wheel);
  const guard = thinPanel(fairNet([guardRow(0.232, 0.026), guardRow(0.290, 0.024), guardRow(0.350, 0.020), guardRow(0.410, 0.014), guardRow(0.466, 0.004)], { along: 1, across: 2 }), { back: 0.004 });
  put(merged([guard, otherSide(guard)]), white, wheel, 'forkGuards');
  // The caliper on its bracket behind the left leg, gripping the disc's back edge, and its hose up behind the guard.
  const c = DISC.front;
  const a = 2.62; // round from the front, over the top, to behind
  const body = merged([box(0.014, 0.034, 0.060, 0.013, 0, 0, 0.005), box(0.010, 0.034, 0.056, -0.008, 0, 0, 0.003), box(0.030, 0.010, 0.040, 0.002, 0.020, 0, 0.003), ...[-0.014, 0.014].map((z) => rod([0.018, 0, z], [0.0245, 0, z], 0.0110, 10))]);
  body.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2 - a).setPosition(c.x, Math.sin(a) * (c.r - 0.006), Math.cos(a) * (c.r - 0.006)));
  put(body, MAT.engineDark, wheel, 'brakeCaliper');
  put(merged([box(0.010, 0.052, 0.052, F.x - 0.022, 0.020, -0.052, 0.003)]), MAT.alloy, wheel);
  put(cableGeometry([[c.x + 0.013, 0.048, -0.079], [F.x - 0.016, 0.110, -0.062], [F.x - 0.004, 0.150, -0.060], at(1, 0.390)], 0.0042, { sag: 0, steps: 4, radial: 6 }), MAT.rubber, wheel);
}

/** The rear brake's caliper on the right, over the disc on the arm's end (in the rear wheel's group, so it moves with the swingarm). */
export function buildTzRearBrake(wheel: THREE.Object3D, MAT: MatSet): void {
  const { x, r } = DISC.rear;
  const a = 0.62; // forward and up
  const g = merged([box(0.014, 0.032, 0.054, -0.012, 0, 0, 0.005), box(0.010, 0.032, 0.050, 0.008, 0, 0, 0.003), box(0.030, 0.010, 0.036, -0.002, 0.019, 0, 0.003), rod([-0.017, 0, 0], [-0.0235, 0, 0], 0.0120, 10), box(0.010, 0.040, 0.030, -0.012, -0.030, 0, 0.003)]);
  g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2 - a).setPosition(x, Math.sin(a) * (r - 0.004), Math.cos(a) * (r - 0.004)));
  put(g, MAT.engineDark, wheel, 'brakeCaliper');
  // Its bracket from the axle, the axle right through both arms and the spacers that stand the hub off them.
  const [cy, cz] = [Math.sin(a) * (r - 0.004), Math.cos(a) * (r - 0.004)];
  put(merged([rod([x - 0.012, 0, 0], [x - 0.012, cy * 0.8, cz * 0.8], 0.0110, 8), rod([-0.072, 0, 0], [-0.034, 0, 0], 0.0170, 12), rod([TZ_CHAIN.x - 0.004, 0, 0], [0.072, 0, 0], 0.0170, 12)]), MAT.alloy, wheel);
  put(rod([-0.098, 0, 0], [0.098, 0, 0], 0.0080, 10), MAT.engineDark, wheel);
}

// The springs --------------------------------------------------------------------

/**
 * Turns `part`, which hangs from (y, z) and is drawn reaching to the back axle as drawn, so it reaches to the axle where it is: drawn a little longer or
 * shorter (4 per cent at most) as our wheel goes straight up and down where a real one swings on its arm.
 */
function reachAxle(part: THREE.Object3D, y: number, z: number, axleY: number): void {
  const [dz, was, now] = [z - TZ_WHEELS.rearZ, R - y, axleY - y];
  const turn = Math.atan2(now, dz) - Math.atan2(was, dz);
  const long = Math.hypot(now, dz) / Math.hypot(was, dz);
  part.rotation.x = turn;
  part.scale.set(1, long, long);
  // about (y, z) and not the group's own origin
  if (part.userData.about) part.position.set(0, y - long * (y * Math.cos(turn) - z * Math.sin(turn)), z - long * (y * Math.sin(turn) + z * Math.cos(turn)));
}

/**
 * Stands the arm, the chain and the front wheel where the springs have them (#2338), each frame as quad.ts has put the wheels: the back axle in the arm's
 * end and the chain on its sprocket, and the front wheel back along the fork's slope, so its legs slide up into the gold tubes and don't stand ahead of them.
 * `wheelY` is each wheel's height in the body's frame, the front's first; the bike is drawn with its springs hanging, where this moves nothing.
 */
export function poseTzSprings(swing: TzSwing, front: THREE.Object3D, wheelY: readonly number[]): void {
  const [f, r] = wheelY;
  const E = TZ_ENGINE.sprocket;
  reachAxle(swing.arm, TZ_SWINGARM.pivot[1], TZ_SWINGARM.pivot[0], r);
  reachAxle(swing.chain, E.y, E.z, r);
  const back = TZ_RAKE * (f - R);
  front.position.x -= back * Math.sin(front.rotation.y);
  front.position.z -= back * Math.cos(front.rotation.y);
}

// Frame ------------------------------------------------------------------------

/** What swings with the back wheel: the arm hung from its pivot, with what is bolted to it, and the chain about the engine's sprocket. */
export interface TzSwing { arm: THREE.Group; chain: THREE.Object3D }

/** The frame: a black tube off the head parting in two under the engine, one down behind it with the pivot's plate, and the silver subframe the seat stands on. */
export function addTzFrame(root: THREE.Object3D, MAT: MatSet): TzSwing {
  const F = TZ_FRAME;
  const run = (pts: readonly (readonly number[])[], x: (i: number) => number): Vec3[] => pts.map(([z, y], i) => [x(i), y, z]);
  const head: Vec3[] = [[0, F.head[0], headZ(F.head[0])], [0, F.head[1], headZ(F.head[1])]];
  const spar = run(F.spar, (i) => [0.018, 0.045, F.x][i]);
  const cradle = run(F.cradle, (i) => [0.004, 0.030, 0.052, F.x, F.x, F.x, F.x][i]);
  put(merged([
    rod(head[0], head[1], 0.0250, 14),
    ...pair([[0.004, 0.735, headZ(0.735) - 0.004], ...spar.slice(1)], 0.0125, { bend: 0.06, steps: 3, radial: 7 }),
    ...pair(run(F.rear, () => F.x), 0.0125, { bend: 0.05, steps: 2, radial: 7 }),
    ...pair([[0.002, 0.668, headZ(0.668) - 0.006], [0.010, 0.642, 0.258], ...cradle.slice(1)], 0.0125, { bend: 0.045, steps: 2, radial: 7 }),
    rod([-0.060, F.cradle[4][1] + 0.003, F.cradle[4][0]], [0.060, F.cradle[4][1] + 0.003, F.cradle[4][0]], 0.0080, 7), rod([-0.057, 0.480, -0.050], [0.057, 0.480, -0.050], 0.0090, 7),
    ...[F.rear[0], F.rear[3]].map(([z, y]) => rod([-0.060, y, z], [0.060, y, z], 0.0110, 8)), ...[1, -1].flatMap((s) => [F.rear[0], F.rear[3]].map(([z, y]) => new THREE.SphereGeometry(0.0165, 7, 5).translate(s * F.x, y, z))), // the tubes right across, and the bosses the rest meet at
    box(0.050, 0.070, 0.040, 0, 0.700, headZ(0.700) - 0.026, 0.008), // the gusset under the head
    ...[1, -1].map((s) => plate([[-0.118, 0.300], [-0.060, 0.292], [-0.034, 0.330], [-0.040, 0.372], [-0.054, 0.430], [-0.080, 0.444], [-0.100, 0.400], [-0.116, 0.386], [-0.122, 0.350]].map(([z, y]): [number, number] => [-z, y]), s * 0.0735 - 0.006, 0.012, 0.002).rotateY(Math.PI / 2)), // the plate the swingarm hangs in, outside each tube
  ]), MAT.frame, root, 'frameTubes');
  put(merged([
    ...pair(run(F.seatRail, (i) => [F.x, 0.066, 0.058][i]), 0.0095, { bend: 0.04, steps: 3, radial: 7 }),
    ...[1, -1].map((s) => bentTube(run(F.strut, (i) => s * [0.090, 0.078, 0.062][i]), 0.0100, { bend: 0.03, steps: 2, radial: 4 })),
    rod([-0.058, F.seatRail[2][1], F.seatRail[2][0]], [0.058, F.seatRail[2][1], F.seatRail[2][0]], 0.0090, 7), rod([-0.066, F.seatRail[1][1], F.seatRail[1][0]], [0.066, F.seatRail[1][1], F.seatRail[1][0]], 0.0080, 7),
  ]), MAT.alloy, root);
  const A = TZ_SWINGARM;
  // The arms: a deep box at the pivot drawing in to the axle, a brace across behind the pivot, the blocks the axle slides in and its nuts.
  const arm = plate([[A.pivot[0] + 0.024, A.pivot[1] + 0.026], [A.pivot[0] - 0.050, A.pivot[1] + 0.010], [A.axle[0] + 0.045, A.axle[1] + 0.024], [A.axle[0] - 0.040, A.axle[1] + 0.018], [A.axle[0] - 0.046, A.axle[1] - 0.014], [A.axle[0] + 0.045, A.axle[1] - 0.012], [A.pivot[0] - 0.060, A.pivot[1] - 0.042], [A.pivot[0] + 0.020, A.pivot[1] - 0.026]].map(([z, y]): [number, number] => [-z, y]), -A.w / 2, A.w, 0.004).rotateY(Math.PI / 2);
  const swing = new THREE.Group();
  swing.name = 'swing';
  swing.userData.keep = true;
  swing.position.set(0, A.pivot[1], A.pivot[0]);
  root.add(swing);
  const hung = (geo: THREE.BufferGeometry, mat: THREE.Material, name = '') => put(geo.translate(0, -A.pivot[1], -A.pivot[0]), mat, swing, name);
  hung(merged([
    arm.clone().translate(A.x, 0, 0), arm.translate(-A.x, 0, 0), box(A.x * 2 - 0.02, 0.034, 0.040, 0, A.pivot[1] - 0.026, A.pivot[0] - 0.105, 0.006), box(0.030, 0.050, 0.030, 0, A.pivot[1] + 0.004, A.pivot[0] - 0.105, 0.004),
    ...[1, -1].map((s) => hexBolt([s * 0.090, A.axle[1], A.axle[0]], [s * 0.1060, A.axle[1], A.axle[0]], 0.0120)),
  ]), MAT.alloy, 'swingarm');
  put(merged([1, -1].flatMap((s) => [
    hexBolt([s * 0.076, A.pivot[1], A.pivot[0]], [s * 0.1000, A.pivot[1], A.pivot[0]], 0.0110), hexBolt([s * 0.086, F.strut[0][1], F.strut[0][0]], [s * 0.1040, F.strut[0][1], F.strut[0][0]], 0.0085),
  ])), MAT.chrome, root);
  addShock(root, MAT);
  const E = TZ_ENGINE.sprocket;
  const chain = buildChainDrive(root, { x: TZ_CHAIN.x, front: { y: E.y, z: E.z, r: E.r }, rear: { y: R, z: TZ_WHEELS.rearZ, r: TZ_CHAIN.rearR }, sprocketColour: 0xb4b8bb });
  // The slider over the arm's front and the guide the chain's lower run goes through, both black.
  hung(merged([box(0.030, 0.010, 0.120, TZ_CHAIN.x + 0.006, 0.374, -0.128, 0.003), ...[-0.0125, 0.0125].map((x) => plate([[0.330, 0.200], [0.372, 0.186], [0.396, 0.128], [0.372, 0.116], [0.342, 0.140]], TZ_CHAIN.x + x - 0.0025, 0.005, 0.001).rotateY(Math.PI / 2)), box(0.040, 0.050, 0.020, TZ_CHAIN.x + 0.005, 0.212, -0.350, 0.003)]), MAT.plastic).userData.farOff = true;
  chain.group.userData.about = true;
  return { arm: swing, chain: chain.group };
}

/** The one shock: its alloy body in a silver spring with a yellow perch, from the arm up to the frame, and its bottle beside it on the right with its valve's cap. */
function addShock(root: THREE.Object3D, MAT: MatSet): void {
  const [a, b] = [TZ_SHOCK.bottom, TZ_SHOCK.top].map((p) => new THREE.Vector3(...p));
  const shock = new THREE.Group();
  shock.position.copy(a);
  shock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  root.add(shock);
  const long = a.distanceTo(b);
  put(merged([turned([0, 0, 0], [0, 1, 0], [[0.0001, -0.012], [0.014, -0.012], [0.016, 0.020], [0.026, 0.022], [0.026, 0.028], [0.0100, 0.030], [0.0100, long * 0.52], [0.0190, long * 0.54], [0.0190, long - 0.012], [0.0130, long], [0.0001, long]], 10), rod([-0.026, 0, 0], [0.026, 0, 0], 0.0100, 10)]), MAT.alloy, shock);
  const turns = 6;
  const coil = Array.from({ length: turns * 12 + 1 }, (_, i): Vec3 => [Math.cos((i / 12) * 2 * Math.PI) * 0.0275, 0.028 + (i / (turns * 12)) * long * 0.50, Math.sin((i / 12) * 2 * Math.PI) * 0.0275]);
  put(sweepGeometry(coil, 0.0040, { radial: 5 }), MAT.chrome, shock);
  put(rod([0, 0.028 + long * 0.50, 0], [0, 0.046 + long * 0.50, 0], 0.0305, 16), tzGold(), shock);
  const [lo, hi] = TZ_SHOCK.bottle;
  const tall = new THREE.Vector3(...lo).distanceTo(new THREE.Vector3(...hi));
  put(turned(lo, hi, [[0.0001, 0], [0.0225, 0.001], [0.0250, 0.005], [0.0250, tall - 0.018], [0.0190, tall - 0.004], [0.0130, tall], [0.0001, tall]], 12), MAT.alloy, root);
  const up = new THREE.Vector3(...hi).sub(new THREE.Vector3(...lo)).normalize();
  const cap = new THREE.Vector3(...hi).addScaledVector(up, 0.007);
  put(rod([cap.x + 0.012, cap.y, cap.z], [cap.x - 0.016, cap.y, cap.z], 0.0155, 12), MAT.chrome, root);
  put(cableGeometry([[lo[0], lo[1] + 0.008, lo[2] + 0.003], [-0.070, lo[1] - 0.030, lo[2] - 0.004], [-0.030, lo[1] - 0.012, lo[2] - 0.026], [-0.004, a.y + (b.y - a.y) * 0.7, a.z + (b.z - a.z) * 0.7]], 0.0055, { sag: 0, steps: 4, radial: 6 }), MAT.rubber, root);
}

/** Toothed pegs on their brackets, the gear lever low on the left and the brake pedal curled round under the clutch's cover on the right. */
export function addTzPegs(root: THREE.Object3D, MAT: MatSet): void {
  const P = TZ_PEGS;
  const peg = toothedPeg(0.074, 0.036, 6);
  for (const s of [1, -1]) put(peg, MAT.steel, root, s > 0 ? 'pegLeft' : 'pegRight').position.set(s * P.x, P.y, P.z);
  const bracket: Vec3[] = [[0.066, 0.298, -0.084], [0.108, 0.274, -0.070], [0.156, P.y, P.z]];
  put(merged([bentTube(bracket, 0.0110, { bend: 0.03, steps: 2, radial: 7 }), bentTube(flipX(bracket), 0.0110, { bend: 0.03, steps: 2, radial: 7 }), ...[1, -1].map((s) => rib(0.016, 0.030, 0.034, s * 0.148, P.y - 0.002, P.z))]), MAT.frame, root);
  // The gear lever, off its splined shaft forward to a rubbered tip; the pedal, off its pivot behind the plate up over and down under the cover.
  put(merged([
    rod([0.036, 0.316, -0.016], [0.094, 0.316, -0.016], 0.0105, 10), bentTube([[0.088, 0.316, -0.016], [0.100, 0.322, 0.020], [0.120, 0.312, 0.078]], 0.0062, { bend: 0.02, steps: 3, radial: 7 }), rod([0.114, 0.311, 0.080], [0.136, 0.311, 0.082], 0.0056, 8),
    rod([-0.064, 0.314, -0.050], [-0.112, 0.314, -0.050], 0.0110, 10), bentTube([[-0.106, 0.314, -0.050], [-0.124, 0.324, -0.030], [-0.146, 0.298, 0.000], [-0.150, 0.288, 0.022], [-0.150, 0.302, 0.064]], 0.0070, { bend: 0.028, steps: 3, radial: 7 }),
    toothedPeg(0.034, 0.026, 3).translate(-0.156, 0.309, 0.076),
  ]), MAT.alloy, root, 'footLevers').userData.farOff = true;
  put(rod([0.120, 0.311, 0.0805], [0.150, 0.311, 0.0835], 0.0090, 10), MAT.plastic, root);
}

