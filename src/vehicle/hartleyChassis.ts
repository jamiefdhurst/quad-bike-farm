import * as THREE from 'three';
import { bentTube, rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { boltHead, rib, turned } from './barPieces.ts';
import { otherSide } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';
import { treadTyre } from './detail/tread.ts';
import { facing } from './mowerPanels.ts';
import { HARTLEY_AXLE, HARTLEY_CASTING, HARTLEY_RODS, HARTLEY_STOOD, MF_WHEELS } from './hartleyBody.ts';
import type { HartleyMats } from './hartleyPanels.ts';

// What the tractor stands on (#2343): the cast housings bolted end to end that are its frame, the back axle, the lift and the three-point linkage, the front axle's
// beam on its pivot with the radius rods and drag links down both sides, and the wheels. Heights are off the ground, but for the linkage's ends, which are the game's.

const cached = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  const g = cached.get(key) ?? make();
  cached.set(key, g);
  return g;
};
const flip = (s: number) => ([x, y, z]: Vec3): Vec3 => [x * s, y, z];
/** A length of chain from `a` to `b`, hanging by `sag`: its links turned a quarter each to the next. (The world's `chainAlong` has bigger links and costs several times this, for a chain a gate hangs on.) */
function chain(a: Vec3, b: Vec3, sag: number, n: number): THREE.BufferGeometry[] {
  const at = (t: number): THREE.Vector3 => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t);
  return Array.from({ length: n }, (_, i) => {
    const [p, q] = [at(i / n), at((i + 1) / n)];
    const g = new THREE.TorusGeometry(0.0090, 0.0026, 4, 8).scale(1.65, 1, 1).rotateX((i % 2) * (Math.PI / 2));
    return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
  });
}

/** The clutch's housing, the gearbox and the middle with the axle in it, their flanges bolted together, the steering box and the covers on top. */
export function addHartleyCastings(root: THREE.Object3D, M: HartleyMats): void {
  const C = HARTLEY_CASTING;
  const F = C.flange;
  // Each side of the clutch's housing drops from the engine's width to the gearbox's, its foot rising behind the flywheel.
  const bell = facing([[0.176, C.top + 0.005], [0.176, 0.392], [0.120, 0.366], [0.020, 0.362], [-0.110, 0.372], [F, 0.392], [F, C.top - 0.002], [0.060, C.top]], -0.150, 0.300, 0.012);
  put(merged([
    bell, turned([0, 0.560, 0.172], [0, 0.560, -9], [[0.0001, 0], [0.192, 0], [0.192, 0.050], [0.166, 0.150], [0.150, 0.190]], 24),
    box(0.300, 0.350, F - C.gearbox, 0, 0.568, (F + C.gearbox) / 2, 0.014), // the gearbox
    ...[0.012, -0.012].map((dz) => facing([[F + dz + 0.011, 0.770], [F + dz + 0.011, 0.375], [F + dz - 0.011, 0.375], [F + dz - 0.011, 0.770]], -0.172, 0.344, 0.003)),
    box(0.340, 0.330, 0.440, 0, 0.575, -0.855, 0.020), turned([0, 0.560, -1.062], [0, 0.560, -9], [[0.196, 0], [0.196, 0.020], [0.182, 0.024], [0.170, 0.050], [0.112, 0.076], [0.0001, 0.078]], 26), // the back end with its big round cover
    // Ribs down the sides and under the axle.
    ...[1, -1].flatMap((s) => [rib(0.012, 0.300, 0.010, s * 0.155, 0.568, -0.410), rib(0.012, 0.012, 0.330, s * 0.155, 0.660, -0.455), rib(0.014, 0.014, 0.250, s * 0.154, 0.640, -0.060)]),
  ]), M.grey, root, 'gearbox');
  const bolts: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) for (const y of [0.405, 0.470, 0.535, 0.600, 0.665, 0.730]) bolts.push(boltHead([s * 0.156, y, F + 0.034], [s * 0.156, y, F - 0.036], 0.0085));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26; bolts.push(boltHead([Math.cos(a) * 0.184, 0.560 + Math.sin(a) * 0.184, -1.082], [Math.cos(a) * 0.184, 0.560 + Math.sin(a) * 0.184, -1.0945], 0.0088)); }
  bolts.push(turned([0, 0.372, 0.030], [0, -9, 0.030], [[0.022, 0], [0.022, 0.012], [0.012, 0.014], [0.012, 0.026], [0.0001, 0.026]], 8), boltHead([0, 0.420, -0.520], [0, 0.378, -0.520], 0.016)); // the drain plugs
  // The top cover the levers stand on, the steering's box under the cowl, and the lift's cover under the seat with the bolts round them.
  const covers = [box(0.236, 0.050, 0.300, 0, 0.768, -0.430, 0.008), box(0.190, 0.028, 0.205, 0, 0.800, -0.400, 0.006), box(0.180, 0.150, 0.250, 0, 0.810, 0.045, 0.014), box(0.320, 0.020, 0.260, 0, 0.752, 0.010, 0.004), turned([0, 0.870, 0.0876], [0, 0.870 + Math.cos(0.75), 0.0876 - Math.sin(0.75)], [[0.060, -0.048], [0.060, 0], [0.050, 0.030], [0.035, 0.050], [0.035, 0.152], [0.0001, 0.152]], 16)];
  for (const s of [1, -1]) for (const z of [-0.310, -0.390, -0.470, -0.550]) bolts.push(boltHead([s * 0.106, 0.790, z], [s * 0.106, 0.8010, z], 0.0078));
  for (const s of [1, -1]) for (const z of [-0.085, 0.105]) bolts.push(boltHead([s * 0.140, 0.760, z], [s * 0.140, 0.7710, z], 0.0085));
  put(merged(covers), M.grey, root);
  put(merged([box(0.300, 0.085, 0.420, 0, 0.782, -0.800, 0.012), box(0.250, 0.050, 0.340, 0, 0.838, -0.770, 0.010)]), M.grey, root, 'tunnelCover');
  for (const s of [1, -1]) for (const z of [-0.620, -0.720, -0.820, -0.920]) bolts.push(boltHead([s * 0.137, 0.822, z], [s * 0.137, 0.8340, z], 0.0085));
  // What the bare sides of the clutch's housing and the gearbox show close to: ribs, a round cover, a plate with its bolts, a filler's plug, and the lip at the foot.
  for (const s of [1, -1]) {
    bolts.push(rib(0.012, 0.240, 0.012, s * 0.153, 0.560, -0.060));
    bolts.push(turned([s * 0.147, 0.500, -0.170], [s * 9, 0.500, -0.170], [[0.058, 0], [0.058, 0.008], [0.050, 0.012], [0.020, 0.014], [0.0001, 0.014]], 16));
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; bolts.push(boltHead([s * 0.157, 0.500 + Math.sin(a) * 0.045, -0.170 + Math.cos(a) * 0.045], [s * 0.1640, 0.500 + Math.sin(a) * 0.045, -0.170 + Math.cos(a) * 0.045], 0.0062)); }
    bolts.push(box(0.010, 0.120, 0.150, s * 0.1525, 0.575, -0.520, 0.003), rib(0.012, 0.014, 0.330, s * 0.151, 0.420, -0.455), rib(0.012, 0.280, 0.012, s * 0.151, 0.560, -0.325), turned([s * 0.150, 0.470, -0.385], [s * 9, 0.470, -0.385], [[0.022, 0], [0.022, 0.006], [0.012, 0.007], [0.012, 0.018], [0.0001, 0.018]], 8));
    for (const y of [0.530, 0.620]) for (const z of [-0.460, -0.580]) bolts.push(boltHead([s * 0.156, y, z], [s * 0.1635, y, z], 0.0065));
    for (const y of [0.450, 0.560, 0.670]) bolts.push(boltHead([s * 0.169, y, -0.700], [s * 0.1775, y, -0.700], 0.0085));
    bolts.push(rib(0.014, 0.260, 0.014, s * 0.170, 0.575, -0.735));
  }
  put(merged(bolts), M.bolt, root);

  // The axle's trumpets out to the wheels, and the brakes' drums on them.
  const y = MF_WHEELS.rearR;
  put(merged([1, -1].map((s) => turned([s * 0.150, y, MF_WHEELS.rearZ], [s * 9, y, MF_WHEELS.rearZ], [[0.128, 0], [0.128, 0.018], [0.098, 0.030], [0.074, 0.120], [0.070, 0.220], [0.086, 0.236], [0.086, 0.262], [0.050, 0.266], [0.050, 0.545]], 18))), M.grey, root);
}

/** The lift and the three-point linkage: the arms on their shaft, the rods down to the lower links, the left one's crank, the check chains, the top link, the drawbar, and the drive's stub. */
export function addHartleyLinkage(root: THREE.Object3D, M: HartleyMats): void {
  const up = HARTLEY_STOOD; // the game's points are in the body's own frame, and this is drawn off the ground
  const end = (s: number): Vec3 => [s * 0.40, 0.50 - up, -1.45];
  const shaft: Vec3 = [0, 0.838, -0.985];
  put(merged([rod([-0.292, shaft[1], shaft[2]], [0.292, shaft[1], shaft[2]], 0.0260, 14), box(0.270, 0.100, 0.110, 0, 0.824, -0.990, 0.014), box(0.090, 0.090, 0.090, 0, 0.868, -1.055, 0.010)]), M.grey, root);
  const pieces: THREE.BufferGeometry[] = [];
  const bright: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const F = flip(s);
    // The arm: a forged bar from the shaft back and a little up, wider at its eye.
    const arm = facing([[-0.950, 0.862], [-0.985, 0.872], [-1.030, 0.862], [-1.190, 0.856], [-1.212, 0.842], [-1.206, 0.822], [-1.180, 0.816], [-1.030, 0.812], [-0.980, 0.800], [-0.946, 0.818]], 0.272, 0.026, 0.004);
    pieces.push(s > 0 ? arm : otherSide(arm));
    const top = F([0.312, 0.838, -1.192]);
    const foot = F([0.330, 0.455, -1.246]);
    pieces.push(rod(F([0.268, 0.838, -1.192]), F([0.334, 0.838, -1.192]), 0.0130, 8));
    if (s > 0) pieces.push(rod(top, foot, 0.0125, 8), turned(F([0.318, 0.700, -1.212]), foot, [[0.0125, 0], [0.0190, 0.006], [0.0190, 0.130], [0.0125, 0.136]], 10));
    else { // the right one's levelling box, with its crank up beside you
      pieces.push(turned(top, foot, [[0.0001, -0.030], [0.030, -0.028], [0.034, 0.010], [0.024, 0.036], [0.0165, 0.050], [0.0165, 0.250], [0.0115, 0.256], [0.0115, 0.386]], 12));
      pieces.push(bentTube([F([0.312, 0.862, -1.190]), F([0.316, 1.030, -1.120]), F([0.362, 1.044, -1.108]), F([0.366, 1.112, -1.080])], 0.0080, { bend: 0.016, steps: 2, radial: 7 }));
    }
    pieces.push(box(0.040, 0.050, 0.040, foot[0], foot[1] - 0.004, foot[2], 0.004));
    // The lower link: a flat bar on edge from its pin under the axle, cranked out to the ball at its end.
    const link: Vec3[] = [F([0.205, 0.430, -0.930]), F([0.300, 0.436, -1.130]), F([0.372, 0.418, -1.340]), end(s)];
    pieces.push(flatBar(link, 0.052, 0.014), turned(F([0.170, 0.430, -0.930]), F([9, 0.430, -0.930]), [[0.0001, 0], [0.026, 0], [0.026, 0.028], [0.016, 0.030], [0.016, 0.062], [0.0001, 0.062]], 10));
    const e = end(s);
    pieces.push(turned([e[0] - 0.020 * s, e[1], e[2]], [9 * s, e[1], e[2]], [[0.018, 0], [0.034, 0.004], [0.034, 0.036], [0.018, 0.040]], 14));
    bright.push(...chain(F([0.110, 0.445, -1.140]), F([0.322, 0.425, -1.205]), 0.045, 9));
    pieces.push(box(0.036, 0.040, 0.030, s * 0.106, 0.452, -1.130, 0.004));
  }
  // The cross shaft the drawbar hangs on, the drawbar with its pin, and the top link folded down to it.
  pieces.push(rod([-0.418, 0.50 - up, -1.45], [0.418, 0.50 - up, -1.45], 0.0150, 10));
  pieces.push(box(0.076, 0.036, 0.735, 0, 0.50 - up, -1.3225, 0.005), box(0.118, 0.066, 0.046, 0, 0.50 - up, -1.45, 0.006),  ...[-1.650, -1.580].map((z) => turned([0, 0.518 - up - 0.0005, z], [0, 9, z], [[0.0170, 0], [0.0170, 0.0014], [0.0001, 0.0014]], 10)), box(0.110, 0.080, 0.030, 0, 0.452, -1.150, 0.006));
  bright.push(turned([0, 0.450 - up, -1.5], [0, 9, -1.5], [[0.0001, 0], [0.0170, 0.003], [0.0170, 0.088], [0.0250, 0.092], [0.0250, 0.102], [0.0001, 0.106]], 10), new THREE.TorusGeometry(0.018, 0.0028, 5, 12).translate(0, 0.572 - up, -1.5));
  const folded: THREE.BufferGeometry[] = [];
  const [ta, tb]: [Vec3, Vec3] = [[0, 0.880, -1.105], [0, 0.690, -1.395]];
  pieces.push(...[1, -1].map((s) => facing([[-1.075, 0.905], [-1.110, 0.908], [-1.126, 0.884], [-1.110, 0.858], [-1.075, 0.850]], s * 0.026 - 0.006, 0.012, 0.002)), rod([-0.038, ta[1], ta[2]], [0.038, ta[1], ta[2]], 0.0100, 8));
  folded.push(turned(ta, tb, [[0.0001, -0.016], [0.0170, -0.012], [0.0170, 0.012], [0.0100, 0.020], [0.0100, 0.070], [0.0180, 0.074], [0.0180, 0.270], [0.0100, 0.274], [0.0100, 0.322], [0.0170, 0.328], [0.0170, 0.352], [0.0001, 0.356]], 12), rod([0, 0.770, -1.268], [0.075, 0.782, -1.262], 0.0050, 6));
  put(merged(pieces), M.dark, root, 'linkage');
  put(merged(folded), M.dark, root, 'topLink').userData.keep = true; // folded down out of the way: what goes on the links has its own up to the same pin (tractorModel.ts)
  put(merged(bright.map((g) => (g.index ? g.toNonIndexed() : g))), M.steel, root);
  put(merged([turned([0, 0.560, -1.130], [0, 0.560, -9], [[0.0001, 0], [0.062, 0], [0.062, 0.014], [0.040, 0.022], [0.034, 0.030], [0.034, 0.104], [0.028, 0.112], [0.0001, 0.113]], 14), ...[0, 1, 2, 3].map((i) => { const a = i * (Math.PI / 2) + 0.78; return boltHead([Math.cos(a) * 0.050, 0.560 + Math.sin(a) * 0.050, -1.142], [Math.cos(a) * 0.050, 0.560 + Math.sin(a) * 0.050, -1.152], 0.0072); })]), M.grey, root); // the drive's stub in its cap
}
/** A flat bar on edge through the points, `high` by `thick`. */
function flatBar(path: readonly Vec3[], high: number, thick: number): THREE.BufferGeometry {
  const [h, t] = [high / 2, thick / 2];
  // Its four corners at each point, stood upright and square across the way it runs there; a bend is a joint, and its ends are closed.
  const rings = path.map((p, i): Vec3[] => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const [nx, nz] = [((b[2] - a[2]) / long) * t, (-(b[0] - a[0]) / long) * t];
    return [[p[0] + nx, p[1] + h, p[2] + nz], [p[0] - nx, p[1] + h, p[2] - nz], [p[0] - nx, p[1] - h, p[2] - nz], [p[0] + nx, p[1] - h, p[2] + nz]];
  });
  const at: number[] = [];
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): void => { at.push(...a, ...b, ...c, ...a, ...c, ...d); };
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 4; k++) quad(rings[i - 1][k], rings[i - 1][(k + 1) % 4], rings[i][(k + 1) % 4], rings[i][k]);
  const [first, last] = [rings[0], rings[rings.length - 1]];
  quad(first[3], first[2], first[1], first[0]);
  quad(last[0], last[1], last[2], last[3]);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}

/** The front axle: a beam in two halves that slide in its middle, pinned through a row of holes, rocking on its pin under the front casting; and the rods down both sides. */
export function addHartleyAxle(root: THREE.Object3D, M: HartleyMats): void {
  const A = HARTLEY_AXLE;
  put(merged([
    facing([[0.700, 0.600], [0.700, 0.440], [0.780, 0.420], [1.010, 0.425], [1.040, 0.450], [1.040, 0.545], [0.860, 0.600]], -0.092, 0.184, 0.008), // the casting out ahead of the engine that carries it
    turned([0, A.y, 0.760], [0, A.y, 9], [[0.0001, 0], [0.030, 0.002], [0.030, 0.300], [0.022, 0.306], [0.0001, 0.308]], 14),
  ]), M.grey, root);
  // The middle is a channel, open behind; the ends slide in it.
  // It rocks on its pin as the front wheels go up and down (`rockHartleyAxle`), and the rods each side hinge where they meet the gearbox.
  const rocker = (name: string, y: number, z: number): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    g.userData.keep = true;
    g.position.set(0, y, z);
    root.add(g);
    return g;
  };
  const beam = rocker('axleBeam', A.y, 0);
  const h = A.deep / 2;
  put(merged([
    box(0.560, A.deep, 0.014, 0, A.y, A.z + 0.034, 0.002), box(0.560, 0.012, 0.070, 0, A.y + h - 0.006, A.z, 0.002), box(0.560, 0.012, 0.070, 0, A.y - h + 0.006, A.z, 0.002),
    ...[1, -1].map((s) => box(A.half - 0.170, A.deep - 0.026, 0.040, s * (0.170 + A.half) / 2, A.y, A.z, 0.004)),
  ]).translate(0, -A.y, 0), M.grey, beam, 'frontAxle');
  const holes: THREE.BufferGeometry[] = [];
  const bolts: THREE.BufferGeometry[] = [];
  const fixed: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    for (const x of [0.110, 0.150, 0.190]) holes.push(new THREE.CircleGeometry(0.0085, 8).translate(s * x, A.y, A.z + 0.0416));
    for (const x of [0.300, 0.340]) holes.push(new THREE.CircleGeometry(0.0085, 8).translate(s * x, A.y, A.z + 0.0205));
    for (const x of [0.228, 0.262]) bolts.push(boltHead([s * x, A.y, A.z + 0.036], [s * x, A.y, A.z + 0.052], 0.0120), rod([s * x, A.y, A.z - 0.034], [s * x, A.y, A.z + 0.04], 0.0070, 6));
    // The kingpin's housing on its end, with the steering arm on top of it.
    bolts.push(turned([s * A.kingpin, A.y - 0.062, A.z], [s * A.kingpin, 9, A.z], [[0.0001, 0], [0.024, 0], [0.030, 0.012], [0.030, 0.120], [0.026, 0.128], [0.018, 0.130], [0.018, 0.154], [0.0001, 0.156]], 14));
    const ball = HARTLEY_RODS.drag[0];
    const F = flip(s);
    const rods: THREE.BufferGeometry[] = [];
    bolts.push(bentTube([F([A.kingpin, A.y + 0.084, A.z]), F([A.kingpin - 0.045, A.y + 0.120, A.z - 0.006]), F([ball[0] + 0.045, ball[1] - 0.040, ball[2] + 0.004]), F([ball[0] - 0.004, ball[1] - 0.026, ball[2]])], (t) => 0.0180 - 0.005 * t, { bend: 0.04, steps: 3, radial: 8 }));
    bolts.push(turned(F([ball[0], ball[1] - 0.030, ball[2]]), F([ball[0], 9, ball[2]]), [[0.0110, -0.020], [0.0110, 0.004], [0.0225, 0.008], [0.0245, 0.030], [0.0200, 0.046], [0.0001, 0.050]], 12));
    // The drag link back to the drop arm, and the drop arm down from the steering's box.
    const D = HARTLEY_RODS.drag.map(F);
    rods.push(bentTube(D, 0.0130, { bend: 0.20, steps: 3, radial: 8 }), turned(D[0], D[1], [[0.0185, 0.018], [0.0185, 0.070], [0.0130, 0.074]], 10), turned(D[2], D[1], [[0.0001, -0.012], [0.0215, -0.010], [0.0215, 0.018], [0.0175, 0.024], [0.0175, 0.075], [0.0130, 0.080]], 10));
    const arm = HARTLEY_RODS.arm.map(F);
    fixed.push(bentTube(arm, (t) => 0.0230 - 0.007 * t, { bend: 0.05, steps: 3, radial: 8 }), turned([s * 0.060, arm[0][1], arm[0][2]], [s * 9, arm[0][1], arm[0][2]], [[0.044, 0], [0.044, 0.100], [0.034, 0.104], [0.034, 0.164], [0.031, 0.168], [0.031, 0.194], [0.0001, 0.198]], 14), boltHead(F([0.264, 0.650, -0.075]), F([0.238, 0.650, -0.075]), 0.011));
    // The radius rod: flat and deep at the axle, round where it reaches the gearbox.
    const R = HARTLEY_RODS.radius.map(F);
    rods.push(bentTube(R, (t) => 0.0260 - 0.0105 * t, { bend: 0.10, steps: 3, radial: 8 }), box(0.052, 0.062, 0.100, R[0][0], R[0][1] - 0.004, R[0][2] - 0.012, 0.006), turned(R[2], [s * 0.10, R[2][1], R[2][2] - 0.02], [[0.0001, -0.022], [0.026, -0.018], [0.026, 0.018], [0.020, 0.024], [0.020, 0.080]], 12));
    const [y, z] = [(R[2][1] + D[2][1]) / 2, (R[2][2] + D[2][2]) / 2];
    put(merged(rods).translate(0, -y, -z), M.grey, rocker(s > 0 ? 'axleRodsLeft' : 'axleRodsRight', y, z));
  }
  put(merged(holes).translate(0, -A.y, 0), M.hole, beam);
  put(merged(bolts).translate(0, -A.y, 0), M.grey, beam);
  put(merged(fixed), M.grey, root);
}

/** Rocks the front axle to its wheels: `left` and `right` are how high each stands. The beam turns on its pin, and the rods each side follow its end up and down. */
export function rockHartleyAxle(model: THREE.Object3D): (left: number, right: number) => void {
  const [beam, ...rods] = ['axleBeam', 'axleRodsLeft', 'axleRodsRight'].map((name) => model.getObjectByName(name));
  return (left, right) => {
    const roll = Math.atan2(left - right, 2 * MF_WHEELS.frontX);
    if (beam) beam.rotation.z = roll;
    rods.forEach((g, i) => { if (g) g.rotation.x = -Math.atan2((i ? -1 : 1) * Math.tan(roll) * HARTLEY_RODS.radius[0][0], HARTLEY_AXLE.z - g.position.z); });
  };
}

// Wheels ------------------------------------------------------------------------------

/** A wheel: its tyre, its rim, and in it the dished centre bolted to lugs on the rim (the back) or welded in it (the front), with the hub, its nuts and its cap. */
export function buildHartleyWheel(w: { x: number; front: boolean }, M: HartleyMats): THREE.Group {
  const side = Math.sign(w.x);
  const rear = !w.front;
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  const W = MF_WHEELS;
  const [rimR, wide, count] = rear ? [W.rearRim, W.rearW, 8] : [W.frontRim, W.frontW, 6];
  const face = wide / 2; // the tyre's outer face
  put(once(rear ? 'rear tyre' : 'front tyre', () => (rear ? treadTyre('bars', { radius: W.rearR, width: wide, rimR, segments: 40, open: true }) : treadTyre('ribbed', { radius: W.frontR, width: wide, rimR, segments: 32 }))), M.rubber, spin, 'tyre');
  /** Something turned about the axle: [radius, metres in from the tyre's outer face]. */
  const spun = (profile: readonly [number, number][], n: number): THREE.BufferGeometry => turned([side * face, 0, 0], [-side * 9, 0, 0], profile, n);
  // The rim is a trough with a rolled flange each side of it, seen from inside and out.
  const r = rimR;
  const lip = rear ? 0 : 0.0108; // the ribbed tyre's bead sits further out in it
  put(spun([[r - 0.004, 0.030 - lip], [r + 0.013, 0.012 - lip], [r + 0.022, 0.010 - lip], [r + 0.024, 0.020 - lip], [r - 0.002, 0.040], [r - 0.006, rear ? 0.075 : 0.050], [r - 0.024, wide * 0.42], [r - 0.024, wide * 0.62], [r - 0.006, wide - 0.075 * (rear ? 1 : 0.6)], [r - 0.002, wide - 0.040], [r + 0.024, wide - 0.020 + lip], [r + 0.022, wide - 0.010 + lip], [r + 0.013, wide - 0.012 + lip], [r - 0.004, wide - 0.030 + lip], [r - 0.006, wide - 0.042]], rear ? 34 : 26), M.grey, spin, 'wheelRim');
  if (rear) {
    // A deep dome standing out of the rim, drawn in again to the hub, its edge an octagon so there is daylight between it and the rim between the lugs.
    const disc = spun([[0.310, 0.158], [0.306, 0.150], [0.268, 0.136], [0.230, 0.098], [0.196, 0.072], [0.165, 0.064], [0.140, 0.068], [0.124, 0.078], [0.100, 0.080], [0.050, 0.080]], 32);
    const p = disc.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [y, z] = [p.getY(i), p.getZ(i)];
      const q = Math.hypot(y, z);
      if (q < 0.29) continue;
      const a = ((Math.atan2(y, z) / (Math.PI / 4)) % 1 + 1) % 1;
      const k = Math.cos(Math.PI / 8) / Math.cos((a - 0.5) * (Math.PI / 4));
      p.setY(i, y * k * 1.045);
      p.setZ(i, z * k * 1.045);
    }
    put(disc, M.grey, spin, 'wheelDisc');
    const lugs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const at = (q: number, d: number): Vec3 => [side * (face - d), Math.sin(a) * q, Math.cos(a) * q];
      lugs.push(box(0.022, 0.062, 0.060, 0, 0.330, 0, 0.002).rotateX(Math.PI / 2 - a).translate(side * (face - 0.162), 0, 0), boltHead(at(0.306, 0.146), at(0.306, 0.134), 0.0145));
    }
    put(merged(lugs), M.grey, spin);
  } else put(spun([[r - 0.0235, 0.076], [r - 0.034, 0.058], [r - 0.062, 0.046], [0.112, 0.044], [0.090, 0.056], [0.030, 0.056]], 26), M.grey, spin, 'wheelDisc');
  const hub = rear ? { r: 0.112, at: 0.070, ring: 0.086, nut: 0.0175, cap: 0.050 } : { r: 0.084, at: 0.050, ring: 0.063, nut: 0.0130, cap: 0.033 };
  put(new THREE.CylinderGeometry(hub.r, hub.r, 0.012, 20).rotateZ(Math.PI / 2).translate(side * (face - hub.at), 0, 0), M.grey, spin, 'wheelFlange');
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2;
    put(new THREE.CylinderGeometry(hub.nut, hub.nut, 0.022, 6).rotateZ(Math.PI / 2).translate(side * (face - hub.at + 0.014), Math.sin(a) * hub.ring, Math.cos(a) * hub.ring), M.grey, spin, 'wheelNut');
  }
  // The hub: the back axle's end in a recess, the front one's grease cap standing out.
  put(rear ? spun([[0.066, 0.066], [0.062, 0.046], [0.046, 0.045], [0.044, 0.058], [0.0001, 0.059]], 18) : spun([[0.044, 0.044], [0.042, 0.022], [0.036, 0.016], [0.0001, 0.015]], 14), M.grey, spin, 'wheelHub');
  put(new THREE.CylinderGeometry(rear ? 0.018 : 0.012, rear ? 0.018 : 0.012, 0.012, rear ? 10 : 6).rotateZ(Math.PI / 2).translate(side * (face - (rear ? 0.054 : 0.010)), 0, 0), M.steel, spin, 'wheelCap');
  if (rear) wheel.userData.hubOut = face - hub.at + 0.025; // its nuts are well in from the tyre's face, which the jobs by hand point at (workshop/handJobHost.ts)
  if (rear) put(spun([[0.150, 0.120], [0.150, 0.240], [0.110, 0.250], [0.060, 0.252], [0.0001, 0.252]], 18), M.dark, spin); // the brake's drum behind it
  else {
    put(spun([[0.0560, wide * 0.55], [0.066, wide * 0.60], [0.066, wide * 0.80], [0.040, wide * 0.86], [0.0001, wide * 0.86]], 14), M.grey, spin); // the hub's back, on the stub axle
  }
  return wheel;
}

/**
 * The two stub axles, each with the foot of its kingpin going up into the beam's end. They follow their wheels up and down but don't turn with them: the game
 * steers a wheel about its own middle, 12 cm out from the pin, so a pin that turned with it would swing out of its housing.
 */
export function buildHartleyStubs(M: HartleyMats): THREE.Group[] {
  const W = MF_WHEELS;
  const top = HARTLEY_AXLE.y - W.frontR;
  return [1, -1].map((s) => {
    const g = new THREE.Group();
    g.name = s > 0 ? 'stubAxleLeft' : 'stubAxleRight';
    g.userData.keep = true;
    g.position.set(0, W.frontR + HARTLEY_STOOD, W.frontZ);
    const pin = s * HARTLEY_AXLE.kingpin;
    put(merged([rod([pin, 0.010, 0], [s * (W.frontX + 0.020), 0, 0], 0.0230, 10), turned([pin, -0.036, 0], [pin, 9, 0], [[0.0001, 0], [0.026, 0.002], [0.028, 0.036], [0.021, 0.060], [0.021, top + 0.040]], 12)]), M.grey, g);
    return g;
  });
}
