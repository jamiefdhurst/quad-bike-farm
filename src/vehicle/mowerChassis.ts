import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, lathe, rod } from './quadGeometry.ts';
import { box, merged, put, strip } from './quadPieces.ts';
import { hexBolt, plate, rib, roundedOutline, turned } from './barPieces.ts';
import { bothSides, netSkin } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { treadTyre } from './detail/tread.ts';
import { trimScale } from './detail/trim.ts';
import { facing } from './mowerPanels.ts';
import { MOWER_DECK, MOWER_FRAME, MOWER_HEIGHT, MOWER_SWEEPER, MOWER_WHEELS as W } from './mowerBody.ts';

// What the mower stands on and what it cuts with (#2342), off photos of real ones: turf tyres on pressed wheels, a frame of folded channel, the deck slung under it
// with its belt and its height lever, and behind it the sweeper and the net collector it throws into. Heights are off the ground (MOWER_STOOD).

// Wheels -----------------------------------------------------------------------

const tyres: { f?: THREE.BufferGeometry; r?: THREE.BufferGeometry } = {};
const tyre = (front: boolean): THREE.BufferGeometry => (tyres[front ? 'f' : 'r'] ??= treadTyre('turf', {
  radius: front ? W.frontR : W.rearR, width: front ? W.frontW : W.rearW, rimR: front ? W.frontRim : W.rearRim, count: front ? 28 : 34, segments: 24, open: true,
}));

/** The turf tyre on its pressed wheel: a rolled rim, a dished face and a black cap over the axle's end, and the valve. `side` is which way it faces. */
export function buildMowerSpin(spin: THREE.Object3D, MAT: MatSet, front: boolean, side: number, rimMat: THREE.Material): void {
  const [r, h] = front ? [W.frontRim, W.frontW / 2] : [W.rearRim, W.rearW / 2];
  put(tyre(front), MAT.rubber, spin).userData.farOff = true; // from across the farm only the plain casing inside it is drawn
  const face: [number, number][] = [[r + 0.004, h - 0.026], [r + 0.014, h - 0.018], [r + 0.007, h - 0.012], [r - 0.004, h - 0.014], [r - 0.010, h - 0.026], [r - 0.013, h - 0.052], [r * 0.70, h - 0.056], [r * 0.58, h - 0.044], [0.034, h - 0.042], [0.030, h - 0.034], [0.0001, h - 0.034]];
  put(merged([1, -1].map((s) => strip(toCreasedNormals(lathe(s > 0 ? face : face.map(([a, b]): [number, number] => [a, -b]).reverse(), 18), 0.6).rotateZ(-Math.PI / 2)))), rimMat, spin);
  const x = (d: number): number => side * (h - d);
  const R = front ? W.frontR : W.rearR;
  const casing: [number, number][] = [[r - 0.004, -h * 0.70], [r + 0.012, -h * 0.84], [R * 0.86, -h * 0.88], [R - 0.022, -h * 0.66], [R - 0.020, 0], [R - 0.022, h * 0.66], [R * 0.86, h * 0.88], [r + 0.012, h * 0.84], [r - 0.004, h * 0.70]];
  put(merged([
    strip(lathe(casing, 16).rotateZ(-Math.PI / 2)),
    turned([x(0.036), 0, 0], [x(0.036) + side, 0, 0], [[0.0210, 0], [0.0205, 0.018], [0.0150, 0.025], [0.0001, 0.026]], 12),
    turned([x(0.050), r * 0.62, 0], [x(0.050) + side, r * 0.66, 0], [[0.0050, 0], [0.0045, 0.022], [0.0001, 0.024]], 6),
  ]), MAT.plastic, spin);
  put(rod([-h * 0.8, 0, 0], [h * 0.8, 0, 0], 0.012, 8), MAT.steel, spin);
}

/** What stays with a wheel and doesn't turn: the upright a front one steers on with its arm, and the end of the axle's casing on a back one. */
export function buildMowerHub(wheel: THREE.Object3D, MAT: MatSet, front: boolean, side: number, paint: THREE.Material): void {
  if (!front) {
    put(turned([-side * 0.106, 0, 0], [-side * 0.106 + side, 0, 0], [[0.0001, 0], [0.0420, 0.0005], [0.0420, 0.030], [0.0001, 0.032]], 12), MAT.engineDark, wheel);
    return;
  }
  const x = -side * 0.090;
  put(merged([rod([x, -0.020, 0], [x, 0.036, 0], 0.0180, 9), rod([x, 0, 0], [-side * 0.040, 0, 0], 0.0150, 8), rod([x, 0.094, 0], [x, 0.106, 0], 0.0200, 9)]), paint, wheel);
  put(merged([rod([x, 0.030, 0], [x, 0.128, 0], 0.0110, 8), turned([x, 0.106, 0], [x, 1, 0], [[0.0150, 0], [0.0160, 0.014], [0.0100, 0.024], [0.0001, 0.026]], 9)]), MAT.plastic, wheel);
}

// Frame and axles -----------------------------------------------------------------

/** The two folded channels with what joins them, the front axle's beam on its pivot, the guard bent across under the nose, the gearbox and back axle, and the drawbar. */
export function addMowerFrame(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const F = MOWER_FRAME;
  const [mid, long, high] = [(F.z0 + F.z1) / 2, F.z0 - F.z1, F.y1 - F.y0];
  const rail = [box(0.004, high, long, F.x + 0.014, (F.y0 + F.y1) / 2, mid, 0.0012), box(0.030, 0.004, long, F.x, F.y1 - 0.002, mid, 0.0012), box(0.030, 0.004, long, F.x, F.y0 + 0.002, mid, 0.0012)];
  const front = W.frontZ;
  const loop: Vec3[] = [[0.128, 0.318, 0.735], [0.128, 0.250, 0.752], [0.112, 0.232, 0.756], [0.084, 0.232, 0.756], [0.062, 0.262, 0.756], [0, 0.268, 0.756]];
  put(merged([
    ...rail, ...rail.map((g) => g.clone().scale(-1, 1, 1)).map(turnedOver),
    ...[F.z0 - 0.02, 0.24, -0.27, F.z1 + 0.02].map((z) => box(F.x * 2 + 0.028, 0.044, 0.004, 0, 0.348, z, 0.001)), box(F.x * 2, 0.004, 0.560, 0, F.y1 + 0.001, 0.420, 0.001),
    // The axle's beam, folded down each side, and the pivot it rocks on.
    box(0.500, 0.040, 0.052, 0, 0.240, front, 0.003), ...[1, -1].flatMap((s) => [box(0.032, 0.050, 0.040, s * 0.246, 0.236, front, 0.004), box(0.006, 0.110, 0.070, s * 0.060, 0.285, front, 0.0015)]),
    bentTube([...loop, ...loop.slice(0, -1).reverse().map(([x, y, z]): Vec3 => [-x, y, z])], 0.0070, { bend: 0.014, steps: 2, radial: 6 }),
    ...[1, -1].map((s) => box(0.005, 0.120, 0.062, s * 0.134, 0.268, 0.704, 0.001)),
    // The box across the back, and the frame below it that the sweeper hooks on.
    box(0.300, 0.150, 0.030, 0, 0.466, -0.618, 0.003), ...[1, -1].map((s) => box(0.012, 0.050, 0.110, s * 0.150, 0.350, -0.680, 0.002)), box(0.312, 0.050, 0.010, 0, 0.350, -0.734, 0.002),
  ]), paint, root);
  put(merged([box(0.056, 0.0080, 0.120, 0, 0.330, -0.689, 0.002)]), MAT.steel, root); // the drawbar
  put(merged([rod([0, 0.3342, -0.722], [0, 0.3348, -0.722], 0.0110, 10)]), MAT.hole, root).userData.farOff = true;
  put(merged([
    ...[0.640, 0.520, 0.180, -0.290].flatMap((z) => [1, -1].map((s) => hexBolt([s * 0.144, 0.350, z], [s * 0.153, 0.350, z], 0.0085))), ...[1, -1].map((s) => hexBolt([s * 0.062, 0.300, front], [s * 0.074, 0.300, front], 0.0110)),
    ...[1, -1].map((s) => hexBolt([s * 0.1365, 0.300, 0.732], [s * 0.1450, 0.300, 0.732], 0.0085)), ...[1, -1].flatMap((s) => [0.500, 0.430].map((y) => hexBolt([s * 0.120, y, -0.632], [s * 0.120, y, -0.641], 0.0075))),
    // The steering's drag link down the left, from the foot of the column to the upright, and the rod across.
    rod([0.140, 0.470, 0.215], [0.194, 0.462, 0.215], 0.0110, 8), rod([-0.236, 0.196, 0.560], [0.236, 0.196, 0.560], 0.0075, 7),
    ...[1, -1].map((s) => rod([s * 0.236, 0.200, 0.556], [s * 0.262, 0.204, 0.618], 0.0090, 7)), rod([0.236, 0.196, 0.566], [0.236, 0.330, 0.590], 0.0080, 7),
  ]), MAT.steel, root);
  put(merged([rod([0.186, 0.462, 0.215], [0.238, 0.336, 0.592], 0.0085, 8), ...[[0.186, 0.462, 0.215], [0.238, 0.336, 0.592]].map(([x, y, z]) => rod([x, y - 0.014, z], [x, y + 0.014, z], 0.0125, 8))]), MAT.engine, root);
  put(merged([
    box(0.190, 0.150, 0.210, 0, 0.245, W.rearZ, 0.014), rod([-W.rearX + 0.090, W.rearR, W.rearZ], [W.rearX - 0.090, W.rearR, W.rearZ], 0.0300, 10), ...[1, -1].flatMap((s) => [box(0.014, 0.090, 0.050, s * 0.150, 0.284, W.rearZ, 0.003)]),
    turned([0, 0.318, -0.420], [0, 1, -0.420], [[0.050, 0], [0.050, 0.006], [0.034, 0.010], [0.034, 0.018], [0.050, 0.022], [0.050, 0.028], [0.0001, 0.030]], 14), // its pulley
  ]), MAT.engineDark, root);
}
/** A piece mirrored by a scale has its faces turned in: turned out again. */
function turnedOver(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g;
  for (const name of ['position', 'normal']) {
    const a = o.attributes[name];
    for (let i = 0; i < a.count; i += 3) {
      const [x, y, z] = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x, y, z);
    }
  }
  return o;
}

// The deck -----------------------------------------------------------------------------

/** The deck's outline seen from over it, the left half from the middle of its front round to the middle of its back, [x, z] about its own middle. */
function deckOutline(half: number, front: number, back: number): [number, number][] {
  const n = 9;
  const round = Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = (i / n) * (Math.PI / 2); return [half * Math.sin(a) ** 0.86, front * Math.cos(a) ** 0.80]; });
  return [...round, [half, back * 0.55], [half - 0.016, back * 0.84], [half - 0.060, back], [half * 0.4, back], [0, back]];
}

/** The cutter deck: a pressed pan with a rolled lip, the belt's cover and pulley on it, the little wheels that keep it off the turf, the arms it hangs by and grass caked round its foot. */
export function addMowerDeck(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, grassMat: THREE.Material): void {
  const D = MOWER_DECK;
  const pan = new THREE.Group();
  pan.name = 'deck';
  pan.userData.keep = true;
  pan.position.set(0, 0, D.z);
  root.add(pan);
  const at = (by: number, y: number): Vec3[] => deckOutline(D.half - by, D.front - by, D.back + by).map(([x, z]): Vec3 => [x, y, z]);
  const top = (by: number, y: number, k: number): Vec3[] => at(by, y).map(([x, , z]): Vec3 => [x * k, y, z * k]);
  const round = (r: number, y: number, z: number, from: number): Vec3[] => Array.from({ length: 9 }, (_, i) => { const a = from + (i / 8) * Math.PI; return [r * Math.cos(a), y, z + r * Math.sin(a)]; });
  const belt = [...round(0.1015, D.top + 0.038, -0.010, Math.PI), ...round(0.0455, D.top + 0.059, 0.280, 0)];
  const rows = [at(0.010, D.foot + 0.001), at(0.001, D.foot), at(0, D.foot + 0.006), at(0.0045, D.foot + 0.012), at(0.005, D.top - 0.060), at(0.0080, D.top - 0.050), at(0.018, D.top - 0.044), top(0.024, D.top - 0.004, 0.84), top(0.024, D.top, 0.78), top(0.024, D.top + 0.002, 0.30)];
  put(bothSides(merged([
    netSkin(rows, { crease: 0.5, flip: true }), netSkin([rows[rows.length - 1], rows[rows.length - 1].map((): Vec3 => [0, D.top + 0.002, 0])], { flip: true }),
    netSkin([at(0.010, D.foot + 0.001), at(0.012, D.top - 0.066), top(0.024, D.top - 0.012, 0.76), top(0.030, D.top - 0.012, 0.02)], { crease: 0.5 }), // its inside
  ])), paint, pan);
  put(merged([
    // The turret the blades' spindle stands in, the guard round the pulley, and the hangers.
    turned([0, D.top, -0.010], [0, 1, -0.010], [[0.165, 0], [0.158, 0.010], [0.120, 0.014], [0.060, 0.016]], 20),
    ...[1, -1].map((s) => turned([s * 0.225, D.top - 0.001, -0.010], [s * 0.225, 1, -0.010], [[0.052, 0], [0.050, 0.008], [0.030, 0.011], [0.028, 0.026], [0.0001, 0.027]], 14)), // over each blade's bearing
    ...[0.6, 2.1, 3.9, 5.4].map((a) => rib(0.020, 0.056, 0.006, 0, 0.028, 0.132).applyMatrix4(new THREE.Matrix4().makeRotationY(a)).translate(0, D.top + 0.010, -0.010)),
    ...[1, -1].flatMap((s) => [box(0.008, 0.034, 0.040, s * 0.205, D.top + 0.013, 0.115, 0.0015), box(0.008, 0.034, 0.040, s * 0.205, D.top + 0.013, -0.150, 0.0015)]),
    ...[1, -1].map((s) => rod([s * 0.200, D.top + 0.018, 0.115], [s * 0.150, 0.350, 0.470], 0.0085, 7)), // the arms it hangs by, up to the frame
  ]), paint, pan);
  put(merged([
    turned([0, D.top + 0.012, -0.010], [0, 1, -0.010], [[0.030, 0], [0.030, 0.012], [0.112, 0.014], [0.112, 0.018], [0.098, 0.022], [0.098, 0.030], [0.112, 0.034], [0.112, 0.038], [0.034, 0.040], [0.030, 0.048], [0.0001, 0.048]], 22),
    bentTube([...belt, belt[0]], 0.0055, { bend: 0.004, steps: 1, radial: 5 }), // the belt, round both pulleys
    turned([0, D.top + 0.050, 0.280], [0, 1, 0.280], [[0.050, 0], [0.050, 0.003], [0.042, 0.006], [0.042, 0.012], [0.050, 0.015], [0.050, 0.018], [0.0001, 0.019]], 14),
  ]), MAT.plastic, pan);
  put(merged([
    ...[1, -1].flatMap((s) => [[0.395, D.back + 0.020]].flatMap(([x, z]) => [rod([s * x - 0.0220, D.foot - 0.027, z + Math.sign(z) * 0.034], [s * x + 0.0220, D.foot - 0.027, z + Math.sign(z) * 0.034], 0.0280, 12)])),
  ]), MAT.rubber, pan);
  put(merged([
    ...[1, -1].flatMap((s) => [[0.395, D.back + 0.020]].flatMap(([x, z]) => [-1, 1].map((e) => box(0.0035, 0.060, 0.030, s * x + e * 0.0235, D.foot - 0.003, z + Math.sign(z) * 0.026, 0.001)))),
    ...[1, -1].flatMap((s) => [box(0.410, 0.005, 0.050, s * 0.215, D.foot + 0.020, -0.010, 0.001), rod([s * 0.215, D.foot + 0.016, -0.010], [s * 0.215, D.top, -0.010], 0.0160, 8)]), // the two blades
    ...[1, -1].flatMap((s) => [0.115, -0.150].map((z) => hexBolt([s * 0.209, D.top + 0.016, z], [s * 0.219, D.top + 0.016, z], 0.0085))), rod([-0.150, 0.350, 0.130], [0.150, 0.350, 0.130], 0.0080, 7), ...[1, -1].map((s) => rod([s * 0.152, 0.350, 0.130], [s * 0.205, D.top + 0.016, 0.115], 0.0070, 6)),
  ]), MAT.steel, pan);
  // Cut grass caked round its foot in one uneven crust, thickest at the back where it is thrown out, and thinning to nothing in places.
  const line = at(0, 0).filter(([x]) => x >= 0);
  const crust = [1, -1].map((s) => {
    const dense = new THREE.CatmullRomCurve3(line.map(([x, , z]) => new THREE.Vector3(Math.abs(x), 0, z)), false, 'catmullrom', 0.2).getSpacedPoints(44);
    const rough = (i: number, k: number): number => 0.5 + 0.5 * Math.sin(i * 1.7 + k * 2.3 + s) * Math.sin(i * 0.61 + k);
    const net = dense.map((p, i): Vec3[] => {
      const out = p.clone().setY(0).normalize();
      const thick = Math.min(1, i / 3, (44 - i) / 3) * (0.35 + 0.65 * rough(i, 0));
      return [[-0.004, -0.004], [0.002 + 0.008 * thick * rough(i, 1), -0.006], [0.003 + 0.010 * thick, 0.006 + 0.004 * rough(i, 2)], [-0.003, 0.010 + 0.024 * thick * rough(i, 3)]].map(([o, y]): Vec3 => [s * (p.x + out.x * o), D.foot + y, p.z + out.z * o]);
    });
    return bothSides(netSkin(net, { crease: 1 }));
  });
  put(merged(crust), grassMat, pan);
}

/** The height lever on the right: a bent steel rod with a black grip, out of a grey plate with a notch cut in it for each height. */
export function addMowerHeightLever(root: THREE.Object3D, MAT: MatSet, galvanised: THREE.Material): void {
  const { foot, bend, knob } = MOWER_HEIGHT;
  const lever = new THREE.Group();
  lever.name = 'heightLever';
  lever.userData.keep = true;
  lever.position.set(foot[0], foot[1], foot[2]);
  root.add(lever);
  const here = ([x, y, z]: readonly [number, number, number]): Vec3 => [x - foot[0], y - foot[1], z - foot[2]];
  const way = new THREE.Vector3(...here(knob)).sub(new THREE.Vector3(...here(bend))).normalize();
  const top = new THREE.Vector3(...here(knob));
  const to = (k: number): Vec3 => { const p = top.clone().addScaledVector(way, k); return [p.x, p.y, p.z]; };
  put(bentTube([[0, 0, 0], here(bend), to(0)], 0.0062, { bend: 0.03, steps: 2, radial: 7 }), galvanised, lever);
  put(merged([turned(to(-0.030), to(1), [[0.0001, 0], [0.0080, 0.0005], [0.0090, 0.006], [0.0150, 0.022], [0.0195, 0.040], [0.0190, 0.056], [0.0130, 0.064], [0.0001, 0.066]], 12)]), MAT.plastic, lever);
  // Its plate, the notches round its top edge, and the angle that bolts it to the deck.
  const n = 7;
  const teeth: [number, number][] = Array.from({ length: n }, (_, i) => { const a = 0.75 + (i / (n - 1)) * 1.35; return [[-0.05, 0.112], [-0.03, 0.098], [0.03, 0.098], [0.05, 0.112]].map(([d, r]): [number, number] => [foot[2] - 0.004 + Math.cos(a + d) * r, foot[1] - 0.064 + Math.sin(a + d) * r]); }).flat();
  put(merged([facing([[foot[2] + 0.092, MOWER_DECK.top + 0.0015], ...teeth, [foot[2] - 0.082, MOWER_DECK.top + 0.0015]], foot[0] + 0.012, 0.004), box(0.044, 0.030, 0.200, foot[0] + 0.030, MOWER_DECK.top - 0.0090, foot[2] + 0.004, 0.001), ...[-0.082, 0.090].map((z) => hexBolt([foot[0] + 0.036, MOWER_DECK.top + 0.0050, foot[2] + z], [foot[0] + 0.036, MOWER_DECK.top + 0.0140, foot[2] + z], 0.0080)), hexBolt([foot[0] - 0.012, foot[1], foot[2]], [foot[0] - 0.022, foot[1], foot[2]], 0.0095), rod([foot[0] - 0.013, foot[1], foot[2]], [foot[0] + 0.030, foot[1], foot[2]], 0.0090, 8)]), galvanised, root);
}

// The sweeper and its collector ------------------------------------------------------------

/** A closed run of [z, y] points with its corners eased. */
const eased = (line: readonly (readonly [number, number])[]): [number, number][] => new THREE.CatmullRomCurve3(line.map(([z, y]) => new THREE.Vector3(z, y, 0)), true, 'catmullrom', 0.22).getPoints(line.length * 2).slice(0, -1).map((p): [number, number] => [p.x, p.y]);

/** The sweeper that flings the cut grass back, and the collector behind: steel sides, a net between them and the bent hoop that lifts it, on two arms from the tractor. */
export function addMowerSweeper(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, netMat: THREE.Material, grassMat: THREE.Material): void {
  const S = MOWER_SWEEPER;
  const side = eased(S.side);
  const end = eased(S.collector);
  const both = (g: (s: number) => THREE.BufferGeometry[]): THREE.BufferGeometry[] => [1, -1].flatMap(g);
  const [hx] = S.hoop[0];
  put(merged([
    ...both((s) => [facing(side, s > 0 ? S.x - 0.003 : -S.x, 0.003), facing(S.arm, s > 0 ? S.x - 0.0055 : -S.x + 0.0025, 0.003), facing(end, s > 0 ? S.x - 0.003 : -S.x, 0.003)]),
    // Its hood, open to the back, and the tray under the collector's mouth.
    netSkin([[-0.830, 0.460], [-0.778, 0.558], [-0.716, 0.498], [-0.716, 0.456], [-0.780, 0.342], [-0.769, 0.270], [-0.784, 0.190]].map(([z, y]): Vec3[] => [[-S.x + 0.003, y, z], [S.x - 0.003, y, z]]), { crease: 0.5 }),
    box(S.x * 2, 0.004, 0.240, 0, 0.228, -1.075, 0.001), ...both((s) => [box(0.020, 0.030, 0.150, s * 0.150, 0.350, -0.800, 0.003)]),
    bentTube([...S.hoop.map(([x, y, z]): Vec3 => [x, y, z]), ...[...S.hoop].reverse().map(([x, y, z]): Vec3 => [-x, y, z])], 0.0105, { bend: 0.045, steps: 3, radial: 8 }),
    ...both((s) => [box(0.007, 0.030, 0.235, s * (S.x + 0.0005), 0.450, -1.0275, 0.001)]), // the arm each side that carries the collector
    // The rods along the collector's edges that carry the net.
    ...[[-1.166, 0.829], [-1.456, 0.825], [-1.662, 0.500], [-1.114, 0.560]].map(([z, y]) => rod([-S.x + 0.002, y, z], [S.x - 0.002, y, z], 0.0070, 7)),
  ]), paint, root);
  // The net, sagging a little between the rods: up from the sweeper's hood, inside the hoop, over the top, down the back and under.
  const sags = [0, 0, 0.012, 0, 0.006, 0.020, 0.004, 0, 0.004, 0.006, 0.006, 0.008, 0.008, 0.006, 0.002, 0, 0];
  const net = S.net.map(([z, y], i): Vec3[] => [-1, -0.6, -0.2, 0.2, 0.6, 1].map((k): Vec3 => { const d = sags[i] * (1 - k * k); const w = z > -1.1 ? Math.abs(S.hoop[0][0]) - 0.018 : S.x - 0.0022; return [k * w, y - (z > -1.5 ? d : 0), z + (z > -1.5 ? 0 : d)]; }));
  const cloth = netSkin(net, { crease: 1 });
  const { position } = cloth.attributes;
  cloth.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => [position.getX(i) * 0.35, (position.getY(i) - position.getZ(i)) * 0.35]).flat(), 2));
  put(trimScale(cloth, 'cloth'), netMat, root);
  put(merged([
    rod([-S.x + 0.004, 0.300, -0.860], [S.x - 0.004, 0.300, -0.860], 0.0450, 10), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return rib(S.x * 2 - 0.020, 0.070, 0.012, 0, 0.078, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(a)).translate(0, 0.300, -0.860); }), // its brushes
    ...both((s) => [rod([s * (S.x - 0.004), 0.188, -0.930], [s * (S.x + 0.024), 0.188, -0.930], 0.0480, 14)]), // the rollers it runs on, each side
  ]), MAT.plastic, root);
  put(merged([
    ...both((s) => [hexBolt([s * (S.x - 0.004), 0.410, -0.944], [s * (S.x + 0.010), 0.410, -0.944], 0.0100), ...[-0.925, -1.125].map((z) => hexBolt([s * (S.x + 0.003), 0.450, z], [s * (S.x + 0.011), 0.450, z], 0.0085)), hexBolt([s * S.x, 0.300, -0.860], [s * (S.x + 0.012), 0.300, -0.860], 0.0150), ...[[-1.230, 0.826], [-1.371, 0.753], [-1.210, 0.622], [-1.269, 0.641], [-1.075, 0.320]].map(([z, y]) => hexBolt([s * S.x, y, z], [s * (S.x + 0.009), y, z], 0.0085)), rod([s * (S.x + 0.004), 0.641, -1.269], [s * (S.x + 0.004), 0.320, -1.075], 0.0050, 6)]),
    ...both((s) => [rod([s * hx, 0.410, -0.944], [s * (S.x - 0.002), 0.410, -0.944], 0.0080, 6)]),
  ]), MAT.steel, root);
  // What has stuck in its mouth, and a lamp each side at the back.
  put(merged(Array.from({ length: 16 }, (_, i) => { const k = ((i * 7) % 16) / 15; const big = 0.7 + ((i * 5) % 7) * 0.13; return strip(new THREE.IcosahedronGeometry(0.030, 0).scale(1.9 * big, 0.32, 0.8 * big)).rotateZ(((i * 3) % 5) * 0.03 - 0.06).rotateY(i * 1.9).translate(-0.300 + k * 0.600, 0.2405, -1.078 - ((i * 11) % 6) * 0.004); })), grassMat, root);
  put(merged(both((s) => [box(0.092, 0.050, 0.016, s * 0.240, 0.330, -1.677, 0.004), box(0.020, 0.016, 0.060, s * 0.240, 0.330, -1.651, 0.002)])), MAT.plastic, root);
  put(rod([-S.x + 0.002, 0.330, -1.657], [S.x - 0.002, 0.330, -1.657], 0.0060, 6), MAT.steel, root); // what they are bolted to
  for (const s of [1, -1]) put(plate(roundedOutline(0.080, 0.038, 0.008, 2), 0, 0.008, 0.002).rotateY(Math.PI).translate(s * 0.240, 0.330, -1.684), MAT.tail, root, 'tailLight');
}
