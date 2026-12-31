import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, rod, sweepGeometry } from './quadGeometry.ts';
import { box, merged, put, strip } from './quadPieces.ts';
import { boltHead, hexBolt, plate, rib, roundedOutline, turned } from './barPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import { CHOKE_KNOB, CHOKE_MARK } from './tz65Detail.ts';
import { chokeSymbol } from './hornetDetail.ts';
import { domed } from './ploverEngine.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { markBattery, markBelow, partMark } from './partMarks.ts';
import { AG_CARB, AG_CHAIN, AG_ENGINE, AG_EXHAUST, AG_KICK, AG_TAP } from './shepherdBody.ts';

// The farm bike's engine (#2339), off close photos of a real one from both sides: an upright alloy single with square fins right up to a deep head, a round
// boss in the cover each side, the carb behind on its rubber boot, and a black pipe that comes down round the front and back up the right to its silencer.

const E = AG_ENGINE;
type Flat = readonly (readonly [number, number])[];

/** A thin fin off its outline, its edges square: too thin for more. */
const sheet = (outline: Flat, from: number, deep: number): THREE.BufferGeometry =>
  strip(new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u, v))), { depth: deep, bevelEnabled: false }).translate(0, 0, from));
/** A plate standing out of the side `s` of the bike off its outline in [z, y], from `x` out by `deep`. */
const sidePlate = (outline: Flat, s: number, x: number, deep: number, edge: number): THREE.BufferGeometry =>
  plate(outline.map(([z, y]): [number, number] => [-s * z, y]), x, deep, edge).applyMatrix4(new THREE.Matrix4().makeRotationY(s * (Math.PI / 2)));
/** A round boss out of side `s` at (x, y, z). */
const boss = (s: number, x: number, y: number, z: number, profile: Flat, n = 16): THREE.BufferGeometry => turned([s * x, y, z], [s, y, z], profile, n);

function addCases(root: THREE.Object3D, MAT: MatSet): void {
  const h = E.half;
  put(merged([
    ...[1, -1].map((s) => domed(E.case, [-0.045, 0.410], s, [[1, 0], [1, h - 0.012], [0.965, h - 0.002], [0.5, h], [0.04, h]])),
    box(0.104, 0.022, 0.112, 0, 0.520, E.cylinder.z, 0.004), rod([-0.034, 0.440, 0.118], [0.034, 0.440, 0.118], 0.0190, 10), // the deck the barrel stands on, and the lug on the frame's tube
    ...[-0.050, -0.010, 0.030].map((z) => rib(0.120, 0.010, 0.0060, 0, 0.294, z)), hexBolt([0.010, 0.296, -0.090], [0.010, 0.282, -0.090], 0.0115), // the sump's ribs and its drain plug
  ]), MAT.engine, root, 'crankcase');
  // The left: the generator's cover, round, with a plug to time it by and one to turn it over by, on a wider cover that runs back over the sprocket.
  const g = E.generator;
  put(merged([
    domed(E.left, [-0.020, 0.410], 1, [[1, h - 0.006], [1, 0.0950], [0.97, 0.1010], [0.5, 0.1015], [0.04, 0.1015]]),
    boss(1, 0.0990, g.y, g.z, [[g.r + 0.004, 0], [g.r + 0.002, 0.0160], [g.r - 0.003, 0.0240], [g.r - 0.010, 0.0275], [0.0240, 0.0290], [0.0225, 0.0275], [0.0001, 0.0275]], 20),
    boss(1, 0.1000, 0.460, 0.026, [[0.0170, 0], [0.0165, 0.0150], [0.0140, 0.0180], [0.0110, 0.0170], [0.0001, 0.0170]], 12), rib(0.0030, 0.0040, 0.0260, 0.1275, g.y, g.z),
    ...([[0.486, 0.020], [0.450, 0.082], [0.352, 0.074], [0.334, -0.020], [0.350, -0.126], [0.424, -0.152], [0.458, -0.094]] as const).map(([y, z]) => boltHead([0.0995, y, z], [0.1055, y, z], 0.0058)),
  ]), MAT.alloy, root, 'generatorCover');
  // The right: the clutch under a big round boss, the oil filter's cap ahead of it and the filler's plug behind its top.
  const c = E.clutch;
  put(merged([
    domed(E.right, [-0.050, 0.410], -1, [[1, h - 0.006], [1, 0.1010], [0.975, 0.1080], [0.5, 0.1085], [0.04, 0.1085]]),
    boss(-1, 0.1070, c.y, c.z, [[c.r + 0.003, 0], [c.r + 0.001, 0.0130], [c.r - 0.004, 0.0200], [c.r - 0.011, 0.0235], [c.r - 0.015, 0.0225], [0.0001, 0.0225]], 20),
    boss(-1, 0.1060, 0.476, 0.020, [[0.0290, 0], [0.0280, 0.0110], [0.0245, 0.0150], [0.0001, 0.0155]], 14), sidePlate(roundedOutline(0.096, 0.024, 0.005, 1, [c.z, c.y]), -1, 0.1285, 0.0030, 0.0010),
    ...([[0.502, -0.020], [0.500, -0.086], [0.456, -0.134], [0.366, -0.144], [0.322, -0.096], [0.317, -0.010], [0.352, 0.032], [0.424, 0.048]] as const).map(([y, z]) => boltHead([-0.1060, y, z], [-0.1125, y, z], 0.0058)),
  ]), MAT.alloy, root, 'clutchCover');
  // The oil's filler, and the horn.
  put(merged([
    boss(-1, 0.100, 0.487, -0.112, [[0.0001, -0.0160], [0.0125, -0.0160], [0.0125, 0.0150], [0.0100, 0.0180], [0.0001, 0.0180]], 7), rib(0.0130, 0.0250, 0.0050, -0.1215, 0.487, -0.112), // the oil's plug with its dipstick and the one upright wing it is turned by
    boss(-1, 0.0260, 0.666, 0.182, [[0.0001, 0], [0.0290, 0], [0.0290, 0.0130], [0.0240, 0.0180], [0.0001, 0.0170]], 12), rod([-0.030, 0.666, 0.186], [0, 0.680, 0.262], 0.0060, 5), // the horn, under the nose of the tank off the front tube
  ]), MAT.plastic, root);
  put(merged([rod([-0.036, 0.480, 0.112], [0.062, 0.480, 0.112], 0.0245, 12), rod([0.060, 0.480, 0.112], [0.078, 0.480, 0.112], 0.0190, 10)]), MAT.alloy, root, 'starterMotor'); // low on the front of the crankcase
  partMark(root, 'horn', -0.046, 0.666, 0.182);
  partMark(root, 'dipstickLoop', -0.122, 0.500, -0.118);
  partMark(root, 'clutchPlates', c.x + 0.020, c.y, c.z); // the plates under the cover, for fitting a new one by hand (#1466)
  partMark(root, 'crankNut', g.x, g.y, g.z); // behind the round cover on the left, to turn it over by for the valves (#1464)
  partMark(root, 'sump', 0, 0.290, -0.030); // the engine out and in by hand (#1465): where the jack goes, and the mounts' bolts
  partMark(root, 'engineMounts', 0.030, 0.440, 0.118);
}

function addBarrel(root: THREE.Object3D, MAT: MatSet): void {
  const B = E.cylinder;
  const barrel = new THREE.Group();
  barrel.position.set(0, B.y, B.z);
  barrel.rotation.x = B.lean;
  root.add(barrel);
  const up = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-Math.PI / 2);
  const fin = (w: number, d: number, y: number, thick = 0.0034): THREE.BufferGeometry => up(sheet(roundedOutline(w, d, 0.026, 1), y, thick));
  const top = 0.012 + B.fins * B.gap;
  put(merged([
    ...Array.from({ length: B.fins }, (_, i) => fin(0.124 + Math.min(i, 3) * 0.004, 0.142 + Math.min(i, 3) * 0.004, 0.012 + i * B.gap)),
    ...[1, -1].flatMap((x) => [1, -1].map((z) => rod([x * 0.047, 0.004, z * 0.047], [x * 0.047, top, z * 0.047], 0.0060, 5))), box(0.020, top - 0.010, 0.060, 0.050, top / 2, -0.004, 0.003), // the studs, and the cam chain's tower on the left
  ]), MAT.engine, barrel);
  put(box(0.096, top, 0.108, 0, top / 2, 0, 0.012), SATIN(), barrel); // the barrel itself, in shadow between its fins
  // The head: three deeper fins, the cam's box over them with a round cover each end and a square one over each valve.
  const H = top + 0.002;
  put(merged([
    box(0.100, 0.044, 0.096, 0, H + 0.020, 0, 0.008), ...[0, 1, 2].map((i) => fin(0.138, 0.158, H + 0.002 + i * 0.0125, 0.0040)),
    box(0.092, 0.036, 0.070, 0, H + 0.055, 0, 0.008), rod([-0.056, H + 0.052, 0], [0.056, H + 0.052, 0], 0.0230, 12), ...[1, -1].map((z) => box(0.054, 0.034, 0.024, -0.004, H + 0.052, z * 0.045, 0.005)),
    ...[1, -1].flatMap((z) => [1, -1].map((x) => boltHead([-0.004 + x * 0.020, H + 0.052, z * 0.056], [-0.004 + x * 0.020, H + 0.052, z * 0.062], 0.0050))),
    turned([0, H + 0.018, 0.036], [0, H + 0.014, 1], [[0.0260, 0], [0.0240, 0.026], [0.0001, 0.026]], 10), box(0.044, 0.044, 0.030, 0, H + 0.014, -0.058, 0.006),
  ]), MAT.engine, barrel);
  // The plug, low in the right of the head, leaning out; the job by hand pulls its cap off (#1458).
  const P: Vec3 = [-0.050, H + 0.030, 0.020];
  const lean = new THREE.Matrix4().makeRotationZ(0.92).setPosition(...P);
  const seat = new THREE.Object3D();
  seat.name = 'plugSeat';
  seat.position.set(...P);
  seat.rotation.z = 0.92;
  barrel.add(seat);
  put(merged([rod([0, 0, 0], [0, 0.010, 0], 0.0095, 6), rod([0, 0.008, 0], [0, 0.024, 0], 0.0055, 6)]).applyMatrix4(lean), MAT.steel, barrel).userData.farOff = true;
  const cap = put(turned([0, 0, 0], [0, 1, 0], [[0.0090, 0.012], [0.0100, 0.013], [0.0100, 0.020], [0.0085, 0.022], [0.0085, 0.044], [0.0050, 0.050], [0.0001, 0.050]], 9), MAT.plastic, barrel, 'plugCap');
  cap.position.set(...P);
  cap.rotation.z = 0.92;
  const e = new THREE.Vector3(0, 0.048, 0).applyMatrix4(lean);
  put(cableGeometry([[e.x, e.y, e.z], [e.x - 0.016, e.y + 0.022, e.z - 0.010], [-0.066, H + 0.082, -0.020], [-0.034, H + 0.078, -0.060], [-0.012, H + 0.052, -0.084]], 0.0036, { sag: 0, steps: 4, radial: 4 }), MAT.rubber, barrel).userData.farOff = true;
  partMark(barrel, 'cylinder', 0.050, top * 0.5, 0); // the jobs inside it by hand (#1464)
  partMark(barrel, 'headNuts', 0.047, H + 0.045, 0.040);
  partMark(barrel, 'piston', 0, 0.030, 0.050);
  partMark(barrel, 'tappetCovers', -0.004, H + 0.052, 0.062);
  partMark(barrel, 'valveAdjusters', 0.020, H + 0.074, -0.030);
}

function addCarb(root: THREE.Object3D, MAT: MatSet): void {
  const C = AG_CARB;
  markBelow(put(merged([
    turned([C.x, C.y - 0.052, C.z], [C.x, 1, C.z], [[0.0001, 0], [0.0090, 0], [0.0100, 0.006], [0.0225, 0.010], [0.0240, 0.034], [0.0265, 0.036], [0.0265, 0.042], [0.0190, 0.044], [0.0180, 0.074], [0.0225, 0.078], [0.0225, 0.092], [0.0120, 0.098], [0.0001, 0.099]], 12),
    rod([C.x, C.y, C.z + 0.034], [C.x, C.y, C.z - 0.036], C.r, 12), rod([C.x - 0.034, C.y + 0.006, C.z], [C.x + C.len / 2 + 0.010, C.y + 0.006, C.z], 0.0085, 8), box(0.010, 0.030, 0.026, -0.034, C.y + 0.010, C.z, 0.002),
  ]), MAT.engine, root, 'carb'), 'floatBowl'); // the float bowl's screws under it, for the carb jobs by hand (#1460)
  put(merged([
    turned([C.x, C.y, C.z - 0.026], [C.x, C.y - 0.006, C.z - 1], [[0.0225, 0], [0.0265, 0.002], [0.0265, 0.012], [0.0235, 0.015], [0.0270, 0.026], [0.0250, 0.034], [0.0290, 0.046], [0.0290, 0.092]], 12), box(0.100, 0.130, 0.110, 0, 0.584, -0.205, 0.014), // the boot back to the filter's box, under the seat
    rod([C.x, C.y, C.z + 0.026], [C.x, C.y + 0.004, C.z + 0.058], 0.0250, 12),
  ]), MAT.rubber, root, 'airHose');
  partMark(root, 'airFilter', 0, 0.604, -0.232); // the air jobs by hand (#1462): the filter in its box, the boot on to the cylinder
  partMark(root, 'intakeBoot', C.x, C.y, C.z + 0.056);
  markBattery(root, { battery: [-0.060, 0.620, -0.285], red: [-0.060, 0.676, -0.233], black: [-0.060, 0.676, -0.337], holdDown: [-0.060, 0.676, -0.285] }); // under the right side cover, below the seat, for taking it out by hand (#1468)
  put(merged([box(0.046, 0.080, 0.110, -0.052, 0.630, -0.285, 0.003), rib(0.050, 0.0040, 0.024, -0.052, 0.672, -0.285)]), MAT.plastic, root);
  // The choke's plunger, out of the left of the carb (the game moves it along its own y).
  const mount = new THREE.Group();
  mount.userData.keep = true;
  mount.position.set(C.x + C.len / 2 + 0.028, C.y + 0.006, C.z);
  mount.rotation.z = Math.PI / 2; // its +y is towards the carb, so pulling down is pulling out (+x, away)
  root.add(mount);
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.userData.baseY = 0;
  choke.userData.travel = 0.06;
  mount.add(choke);
  put(rod([0, -0.002, 0], [0, 0.034, 0], 0.0040, 7), MAT.chrome, choke);
  put(turned([0, 0, 0], [0, -1, 0], [[0.0001, 0], [0.0130, 0.0020], [0.0140, 0.0045], [0.0140, 0.0110], [0.0125, 0.0130], [0.0001, 0.0132]], 12), CHOKE_KNOB, choke, 'chokeKnob');
  const symbol = chokeSymbol(CHOKE_MARK);
  symbol.rotation.x = Math.PI / 2;
  symbol.position.set(0, -0.0141, 0);
  symbol.scale.setScalar(0.8);
  choke.add(symbol);
}

/** The tap under the tank on the left: a round body with a flat lever, and the pipe from it down to the carb. */
function addTap(root: THREE.Object3D, MAT: MatSet): void {
  const [x, y, z] = AG_TAP.pos;
  put(merged([rod([x - 0.010, y + 0.034, z], [x - 0.010, y, z], 0.0085, 8), rod([x - 0.018, y, z], [x + 0.012, y, z], 0.0150, 12), rod([x - 0.010, y, z], [x - 0.010, y - 0.022, z], 0.0070, 8), rod([x - 0.010, y - 0.020, z], [x - 0.010, y - 0.032, z], 0.0042, 6)]), MAT.engine, root, 'fuelTapBody');
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  tap.position.set(x + 0.012, y, z);
  root.add(tap);
  put(merged([rod([-0.002, 0, 0], [0.006, 0, 0], 0.0125, 12), box(0.0075, 0.0085, 0.036, 0.0080, 0, 0.013, 0.002)]), MAT.steel, tap);
  const C = AG_CARB;
  put(hoseGeometry([[x - 0.010, y - 0.022, z], [x - 0.008, y - 0.052, z - 0.010], [C.x + 0.040, C.y + 0.010, C.z + 0.040], [C.x + 0.020, C.y + 0.004, C.z + 0.012]], 0.0045, { sag: 0.002, steps: 3, radial: 6, clamps: false }).hose, MAT.rubber, root, 'fuelHose');
}

/**
 * A pressed guard with slots through it, in cells: `us` the lines across it and `slots` which of the spaces between them are open but for its top and foot, `edge`
 * its foot and its top at each line, `lean` how far a line leans along it for its height, `bend` how far its face falls back at a height, `deep` how far its outer edge is turned in, to meet what it guards. `at` puts [along, up, out] where it goes.
 */
function pierced(us: readonly number[], slots: readonly number[], edge: readonly (readonly [number, number])[], lean: number, bend: (up: number) => number, thick: number, deep: number, at: (u: number, v: number, w: number) => Vec3): THREE.BufferGeometry {
  const share = [0, 0.31, 0.5, 0.74, 1];
  const point = (i: number, j: number, w: number, k = 1): Vec3 => { const v = edge[i][0] + (edge[i][1] - edge[i][0]) * share[j]; return at(us[i] + (i % (us.length - 1) ? v * lean : 0), v * k, w - bend(v)); };
  const solid = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < us.length - 1 && j < 4 && !(slots.includes(i) && (j === 1 || j === 2));
  const pos: number[] = [];
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): void => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); };
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < 4; j++) {
    if (!solid(i, j)) continue;
    quad(point(i, j, 0), point(i + 1, j, 0), point(i + 1, j + 1, 0), point(i, j + 1, 0));
    // An edge as thick as the metal wherever there is nothing beside it.
    const wall = (i0: number, j0: number, i1: number, j1: number, outer: boolean): void => { const back = (p: number, q: number): Vec3 => (outer ? point(p, q, -deep, 0.84) : point(p, q, -thick)); quad(back(i0, j0), back(i1, j1), point(i1, j1, 0), point(i0, j0, 0)); };
    if (!solid(i, j - 1)) wall(i, j, i + 1, j, j === 0);
    if (!solid(i + 1, j)) wall(i + 1, j, i + 1, j + 1, i + 2 === us.length);
    if (!solid(i, j + 1)) wall(i + 1, j + 1, i, j + 1, j === 3);
    if (!solid(i - 1, j)) wall(i, j + 1, i, j, i === 0);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return toCreasedNormals(g, 0.7); // pressed round, not folded
}

function addExhaust(root: THREE.Object3D, MAT: MatSet): void {
  const X = AG_EXHAUST;
  const line = new THREE.CatmullRomCurve3(X.path.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  put(sweepGeometry(line.getPoints(24), X.r, { radial: 8 }), MAT.plastic, root, 'exhaustPipe');
  const [a, b] = [X.path[0], X.path[1]];
  put(merged([turned([a[0], a[1], a[2]], [b[0], b[1], b[2]], [[0.0185, 0.004], [0.0280, 0.005], [0.0280, 0.014], [0.0230, 0.018], [0.0185, 0.018]], 12), ...[1, -1].map((s) => hexBolt([a[0] + s * 0.026, a[1] + 0.004, a[2] + 0.002], [a[0] + s * 0.026, a[1] + 0.004, a[2] + 0.022], 0.0055))]), MAT.steel, root, 'exhaustFlange');
  const from = new THREE.Vector3(...X.can.from);
  const to = new THREE.Vector3(...X.can.to);
  const way = to.clone().sub(from);
  const long = way.length();
  const dir = way.clone().normalize();
  // Its own frame: x up its guard's face, y along it to the back, z out to the right.
  const out = new THREE.Vector3(-1, 0, 0).projectOnPlane(dir).normalize();
  const can = new THREE.Group();
  can.position.copy(from);
  can.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(dir, out), dir, out));
  root.add(can);
  const { r0, r1 } = X.can;
  // The guard bolted along the outside of it, its slots leant back.
  const up = new THREE.Vector3().crossVectors(dir, out).y > 0 ? 1 : -1; // which way up its own x is
  const lines = [0.004, 0.046, 0.068, 0.106, 0.138, 0.182, 0.216, 0.262, 0.298, 0.348, 0.404, long - 0.006];
  const heights = ([[-0.030, 0.026], [-0.050, 0.042], [-0.053, 0.046], [-0.056, 0.052], [-0.056, 0.055], [-0.056, 0.058], [-0.056, 0.060], [-0.055, 0.061], [-0.054, 0.061], [-0.052, 0.061], [-0.048, 0.060], [-0.036, 0.050]] as const);
  const face = pierced(lines, [1, 3, 5, 7, 9], heights, 0.5, (v) => v * v * 5.2, 0.0060, 0.040, (u, v, w) => [-v, u, 0.0580 + w]);
  const guard = up > 0 ? flip(face.scale(-1, 1, 1)) : face;
  put(merged([guard,
    turned([0, 0.001, 0], [0, 1, 0], [[0.0190, 0], [0.0232, 0.001], [0.0232, 0.018], [0.0190, 0.019]], 12), // the clamp on the pipe, in behind the guard
    new THREE.BoxGeometry(0.012, 0.060, 0.030).translate(0.030, long * 0.42, -0.020), new THREE.BoxGeometry(0.012, 0.040, 0.030).translate(0.030, long * 0.86, -0.020),
  ]), SATIN(), can, 'silencer');
  partMark(can, 'exhaustJoint', 0, 0, 0); // where the pipe slides into the can under its clamp, for the exhaust jobs by hand (#1463)
  put(merged([turned([0, long - 0.004, 0], [0, long + 1, 0], [[0.0240, 0], [0.0240, 0.040], [0.0205, 0.040], [0.0200, 0.006]], 12), ...[0.160, 0.323].map((y) => hexBolt([0, y, 0.0420], [0, y, 0.0640], 0.0085))]), MAT.steel, can, 'silencerTip');
  put(merged([
    turned([0, 0, 0], [0, 1, 0], [[0.0185, 0], [r0 - 0.006, 0.014], [r0, 0.030], [r1, long * 0.5], [r1, long - 0.030], [r1 - 0.010, long - 0.008], [0.0240, long], [0.0001, long]], 16),
    strip(new THREE.CircleGeometry(0.0205, 12).rotateX(-Math.PI / 2)).translate(0, long + 0.012, 0),
  ]), MAT.hole, can, 'silencerBaffle'); // the can itself, matt black, so its guard's slots show; named: kept apart, off with the rest of it (#1615)
  // Its two stays, in to the rail under the seat.
  put(merged([0.44, 0.88].map((k, i) => { const p = from.clone().lerp(to, k); return rod([p.x + 0.020, p.y + 0.010, p.z], [-0.066, i ? 0.784 : 0.742, p.z + 0.010], 0.0070, 6); })), MAT.frame, root);
  // The pierced strip over the pipe beside the engine, held off it by its two bolts.
  const [s0, s1] = [new THREE.Vector3(...X.shield.from), new THREE.Vector3(...X.shield.to)];
  const strap = s1.clone().sub(s0);
  const l = strap.length();
  const u = strap.clone().normalize();
  const upright = new THREE.Vector3().crossVectors(new THREE.Vector3(-1, 0, 0), u);
  const cells = Array.from({ length: 13 }, (_, i) => -l / 2 + (i / 12) * l);
  const shield = pierced(cells, [1, 3, 5, 7, 9], cells.map((_, i) => (i % 12 ? [-0.019, 0.019] : [-0.012, 0.012])), 0.5, (v) => v * v * 26, 0.0040, 0.016, (along, v, w) => s0.clone().lerp(s1, 0.5).addScaledVector(u, along).addScaledVector(upright, v).add(new THREE.Vector3(-0.0235 - w, 0, 0)).toArray());
  put(merged([shield, ...[0.045, 0.955].map((k) => { const p = s0.clone().lerp(s1, k); return hexBolt([p.x - 0.014, p.y, p.z], [p.x - 0.0300, p.y, p.z], 0.0058); })]), SATIN(), root, 'heatShield');
  const tip = new THREE.Object3D();
  tip.name = 'exhaustTip';
  tip.position.copy(to).addScaledVector(dir, 0.040);
  root.add(tip);
}

/** The two pierced guards' satin black plastic, a shade up from the flat black of the can so their slots show, and the barrel in the shadow of its fins. */
const SATIN = (): THREE.Material => paletteMaterial('plastic', { colour: 0x2a2c2e });

/** The same triangles turned over, after a mirror. */
function flip(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position } = g.attributes;
  for (let i = 0; i < position.count; i += 3) {
    const [x, y, z] = [position.getX(i + 1), position.getY(i + 1), position.getZ(i + 1)];
    position.setXYZ(i + 1, position.getX(i + 2), position.getY(i + 2), position.getZ(i + 2));
    position.setXYZ(i + 2, x, y, z);
  }
  return toCreasedNormals(g, 0.7);
}

/** The kickstart: a bright bent lever standing up beside the cover from its shaft, with a ribbed foot along the top of it; named `kickStart` (the game swings it back and down). */
function addKickStart(root: THREE.Object3D, MAT: MatSet): void {
  const K = AG_KICK;
  const pivot = new THREE.Group();
  pivot.name = 'kickStart';
  pivot.userData.keep = true;
  pivot.userData.restAngle = K.restAngle;
  pivot.userData.sweep = K.sweep;
  pivot.position.set(K.x, K.y, K.z);
  pivot.rotation.x = K.restAngle;
  root.add(pivot);
  const foot: Vec3 = [-0.030, 0.190, 0.044];
  put(merged([
    turned([0.050, 0, 0], [-1, 0, 0], [[0.0001, 0], [0.0100, 0], [0.0100, 0.040], [0.0165, 0.041], [0.0175, 0.044], [0.0175, 0.062], [0.0150, 0.064], [0.0001, 0.064]], 12), hexBolt([-0.004, -0.012, 0.016], [-0.004, -0.012, -0.018], 0.0050),
    sweepGeometry(new THREE.CatmullRomCurve3([[-0.006, 0.004, 0], [-0.010, 0.060, -0.004], [-0.018, 0.126, 0.002], [-0.026, 0.172, 0.024], foot].map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal').getPoints(9), (t) => 0.0092 - t * 0.0012, { radial: 7 }),
  ]), MAT.alloy, pivot);
  put(turned([foot[0] + 0.004, foot[1], foot[2]], [-1, foot[1], foot[2]], [[0.0100, 0], [0.0118, 0.002], ...Array.from({ length: 4 }, (_, i): [number, number][] => [[0.0102, 0.008 + i * 0.0130], [0.0118, 0.0140 + i * 0.0130]]).flat(), [0.0118, 0.062], [0.0001, 0.064]], 9), MAT.alloy, pivot, 'kickRubber');
}

/** The engine in the open, with its carb, its tap, its exhaust and its kickstart. */
export function addShepherdEngine(root: THREE.Object3D, MAT: MatSet): void {
  addCases(root, MAT);
  addBarrel(root, MAT);
  addCarb(root, MAT);
  addTap(root, MAT);
  addExhaust(root, MAT);
  addKickStart(root, MAT);
  put(merged([rod([0.040, AG_CHAIN.front.y, AG_CHAIN.front.z], [AG_CHAIN.x + 0.010, AG_CHAIN.front.y, AG_CHAIN.front.z], 0.0120, 8), bentTube([[0.100, 0.440, 0.060], [0.096, 0.470, 0.100], [0.050, 0.540, 0.140], [0.030, 0.640, 0.100]], 0.0040, { bend: 0.03, steps: 2, radial: 5 })]), MAT.steel, root); // the shaft its sprocket is on, and the wire from the generator
}
