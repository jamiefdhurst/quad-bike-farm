import * as THREE from 'three';
import { bentTube, rod, springGeometry } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { boot, hexBolt, plate, rib, turned } from './barPieces.ts';
import { capRing, type Vec3 } from './detail/moulded.ts';
import { netSkin } from './detail/plastics.ts';
import { facing } from './mowerPanels.ts';
import { partMark } from './partMarks.ts';
import { HARTLEY_COWL, HARTLEY_COWL_SHOULDER, HARTLEY_LEVERS, HARTLEY_PEDALS, HARTLEY_SEAT, lineAt, MF_STEERING } from './hartleyBody.ts';
import { backOf, type HartleyMats } from './hartleyPanels.ts';

// What you drive the tractor with (#2343), each control off photos of real ones: the black wheel on its chrome column, the thin rod of the hand throttle, the stop
// knob, the ball-topped gear and range levers in their gaiters, the lift's lever over its cast quadrant, the hand brake, the ribbed pedals, and the seat on its
// sprung arm. Heights are off the ground, but for the steering wheel's, which is where the game has your hands.

const group = (name: string, at: Vec3, parent: THREE.Object3D): THREE.Group => {
  const g = new THREE.Group();
  g.name = name;
  g.userData.keep = true;
  g.position.set(...at);
  parent.add(g);
  return g;
};
/** A ball on the end of a lever, with the collar it is screwed down to. */
const ball = (at: Vec3, r: number, n = 12): THREE.BufferGeometry => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).translate(...at);

/** Where the cowl's top is at (x, z), off the ground, and how it slopes across there (radians, down to the side). */
export function cowlAt(x: number, z: number): { y: number; slope: number } {
  const C = HARTLEY_COWL;
  const line = (values: readonly number[]): number => lineAt(C.z.map((at, i): [number, number] => [at, values[i]]).reverse(), z);
  const [half, top, foot] = [C.half, C.top, C.foot].map(line);
  const y = (u: number): number => top - lineAt(HARTLEY_COWL_SHOULDER, Math.min(0.999, Math.abs(u) / half)) * (top - foot);
  return { y: y(x), slope: Math.atan((y(x - 0.004) - y(x + 0.004)) / 0.008) };
}

/** The steering column out of the cowl's back and the wheel on it: a black rim on three thick tapering spokes and a big domed hub. In the body's own frame. */
export function addHartleySteering(root: THREE.Object3D, M: HartleyMats): void {
  const S = MF_STEERING;
  const column = new THREE.Group();
  column.name = 'steeringColumn';
  column.userData.keep = true;
  column.position.set(S.column[0], S.column[1], S.column[2]);
  column.rotation.x = -S.rake;
  root.add(column);
  put(turned([0, -0.02, 0], [0, 1, 0], [[0.0245, 0], [0.0245, 0.094], [0.0285, 0.096], [0.0285, 0.116], [0.0230, 0.120], [0.0230, 0.142]], 16), M.chrome, column);
  put(merged([boot([0, 0.012, 0], [0, 0.056, 0], 0.044, 0.026, 2, 16)]), M.rubber, column);
  const wheel = group('handlebars', [0, S.length, 0], column);
  put(new THREE.TorusGeometry(S.r, 0.0138, 9, 42).rotateX(Math.PI / 2), M.black, wheel, 'wheelRim');
  put(turned([0, -0.046, 0], [0, 1, 0], [[0.0230, 0], [0.0330, 0.006], [0.0400, 0.020], [0.0500, 0.030], [0.0520, 0.042], [0.0500, 0.050], [0.0470, 0.0515], [0.0440, 0.0590], [0.0300, 0.0670], [0.0140, 0.0705], [0.0001, 0.0710]], 22), M.black, wheel, 'wheelHub');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 - Math.PI / 2; // one straight out to your right
    const at = (q: number, y: number): Vec3 => [Math.sin(a) * q, y, Math.cos(a) * q];
    put(bentTube([at(0.034, -0.016), at(0.120, -0.016), at(S.r - 0.002, 0)], (t) => 0.0165 - 0.0065 * t, { bend: 0.06, steps: 3, radial: 9 }), M.black, wheel, 'wheelSpoke');
  }
  // Where a girl's hands go: the rim at nine and three o'clock, turning with the wheel (npc/companionDriving.ts reads these by name).
  for (const side of [1, -1]) group(side > 0 ? 'gripLeft' : 'gripRight', [side * S.r, 0, 0], wheel);
  group('riderHands', [0, 0, 0], wheel).visible = false; // your own arms aren't drawn: Quad expects the group
}

/** The hand throttle and the stop knob on the cowl, the levers on the castings, and those Quad poses that a tractor hasn't. */
export function addHartleyLevers(root: THREE.Object3D, M: HartleyMats): void {
  // The hand throttle: a thin rod out of a pivot bolted down to the cowl's right shoulder.
  const [hx, hz] = [-0.190, 0.040];
  const on = cowlAt(hx, hz);
  const hand = group('handThrottle', [hx, on.y + 0.014, hz], root);
  partMark(hand, 'throttleCable', 0, 0, 0); // the cable at its pivot, for the job by hand (#1466)
  put(merged([turned([0.020, 0, 0], [-9, 0, 0], [[0.0001, 0], [0.0085, 0.001], [0.0145, 0.005], [0.0145, 0.031], [0.0085, 0.035], [0.0001, 0.036]], 14), bentTube([[0, 0, 0], [0, 0.050, 0], [-0.020, 0.215, 0]], (t) => 0.0062 - 0.0012 * t, { bend: 0.03, steps: 2, radial: 7 })]), M.steel, hand);
  put(turned([-0.0195, 0.206, 0], [-0.0245, 0.246, 0], [[0.0001, 0], [0.0070, 0], [0.0125, 0.008], [0.0155, 0.024], [0.0130, 0.038], [0.0001, 0.044]], 12), M.black, hand, 'throttleGrip');
  const lie = new THREE.Matrix4().makeRotationZ(-Math.abs(on.slope) * -1).setPosition(hx, on.y, hz);
  put(merged([box(0.066, 0.010, 0.046, 0, 0.002, 0, 0.003), ...[0.0245, -0.0245].map((x) => box(0.008, 0.024, 0.028, x, 0.010, 0, 0.002)), ...[1, -1].map((s) => hexBolt([0, 0.006, s * 0.0160], [0, 0.0110, s * 0.0160], 0.0052))]).applyMatrix4(lie), M.dark, root, 'throttleBracket');
  // The stop knob, low on the cowl's back at the right: pulled out to stop it, as the diesel's key does not.
  const [sx, sy] = [-0.105, 1.010];
  const stop = group('stopKnob', [sx, sy, backOf(sy)], root);
  put(rod([0, 0, 0.080], [0, 0, -0.018], 0.0050, 8), M.chrome, stop);
  put(turned([0, 0, -0.014], [0, 0, -9], [[0.0001, 0], [0.0080, 0], [0.0090, 0.006], [0.0185, 0.012], [0.0195, 0.018], [0.0160, 0.024], [0.0001, 0.026]], 14), M.black, stop);
  put(turned([sx, sy, backOf(sy) + 0.003], [sx, sy, -9], [[0.0165, 0], [0.0165, 0.005], [0.0100, 0.010], [0.0070, 0.0105]], 6), M.steel, root);

  // The gear lever and the range lever in black gaiters on the top cover, cranked back to you, each with its black ball.
  const L = HARTLEY_LEVERS;
  const stick = (name: string, at: Vec3, path: Vec3[], r: number, knob: number, foot: number): void => {
    const g = group(name, at, root);
    const [a, b] = [path[path.length - 2], path[path.length - 1]];
    const way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    put(bentTube(path, (t) => r * (1.1 - 0.25 * t), { bend: 0.04, steps: 3, radial: 8 }), M.grey, g);
    put(merged([ball([b[0] + way.x * knob * 0.8, b[1] + way.y * knob * 0.8, b[2] + way.z * knob * 0.8], knob, 14)]), M.black, g);
    put(turned([at[0], at[1] - 0.034, at[2]], [at[0], 9, at[2]], [[foot, 0], [foot, 0.006], [foot * 0.70, 0.010], [foot * 0.78, 0.017], [foot * 0.55, 0.021], [foot * 0.62, 0.028], [foot * 0.36, 0.034], [foot * 0.34, 0.044], [r * 0.95, 0.046]], 14), M.rubber, root);
  };
  stick('gearLever', L.gear, [[0, -0.02, 0], [0, 0.075, 0.004], [0, 0.182, -0.052]], 0.0095, 0.0235, 0.046);
  stick('rangeLever', L.range, [[0, -0.02, 0], [0, 0.040, 0.004], [0.012, 0.112, -0.030]], 0.0075, 0.0180, 0.032);

  // The hand brake: a flat lever with a black grip out of its ratchet on the casting's right, before the seat.
  const P = L.park;
  const park = group('parkBrakeLever', P, root);
  put(merged([box(0.010, 0.170, 0.020, 0, 0.080, 0.004, 0.002), rod([-0.014, 0, 0], [0.014, 0, 0], 0.0105, 10), rod([0.007, 0.040, 0.012], [0.007, 0.150, 0.012], 0.0032, 6)]), M.steel, park);
  put(turned([0, 0.146, 0.004], [0, 9, 0.004], [[0.0001, 0], [0.0135, 0.002], [0.0145, 0.030], [0.0135, 0.072], [0.0085, 0.080], [0.0001, 0.081]], 12), M.black, park);
  const teeth = Array.from({ length: 10 }, (_, i): [number, number][] => { const a = 0.85 + (i / 10) * 1.35; return [[Math.cos(a) * 0.066, Math.sin(a) * 0.066], [Math.cos(a + 0.07) * 0.060, Math.sin(a + 0.07) * 0.060]]; }).flat();
  put(merged([facing([[-0.020, -0.022], [0.020, -0.022], ...teeth].map(([z, y]): [number, number] => [P[2] + z, P[1] + y]), P[0] + 0.0085, 0.006, 0.001), box(0.080, 0.050, 0.060, P[0] + 0.040, P[1] - 0.046, P[2], 0.004)]), M.dark, root);

  // The lift's lever, on the left of the seat over its cast quadrant: forward is down, back is up (posed by poseBaleSpike).
  const Q = L.lift;
  const lift = group('spikeLever', Q, root);
  put(merged([bentTube([[0.004, 0, 0], [0.004, 0.110, 0], [0.022, 0.190, 0]], (t) => 0.0085 - 0.0025 * t, { bend: 0.04, steps: 2, radial: 7 }), rod([-0.006, 0, 0], [0.016, 0, 0], 0.0145, 12)]), M.steel, lift);
  put(merged([ball([0.0250, 0.204, 0], 0.0190, 12)]), M.red, lift);
  const fan = Array.from({ length: 13 }, (_, i): [number, number] => { const a = Math.PI / 2 - 0.86 + (i / 12) * 1.72; return [Q[2] + Math.cos(a) * 0.122, Q[1] + Math.sin(a) * 0.122]; });
  put(merged([
    facing([[Q[2] + 0.050, Q[1] - 0.040], ...fan, [Q[2] - 0.050, Q[1] - 0.040]], Q[0] - 0.016, 0.010, 0.0016), box(0.062, 0.050, 0.110, Q[0] - 0.036, Q[1] - 0.056, Q[2], 0.005),
    ...[0, 12].map((i) => box(0.022, 0.018, 0.014, Q[0] - 0.006, fan[i][1] - 0.004, fan[i][0], 0.002)),
    ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI / 2 - 0.7 + (i / 8) * 1.4; return rib(0.003, 0.018, 0.003, 0, 0, 0).rotateX(Math.PI / 2 - a).translate(Q[0] - 0.0052, Q[1] + Math.sin(a) * 0.110, Q[2] + Math.cos(a) * 0.110); }),
  ]), M.grey, root);

  // Quad still poses a fuel tap and a choke, which a tractor hasn't: they stay hidden.
  for (const name of ['fuelTap', 'chokeLever']) group(name, [0.28, 0.72, 0.5], root).visible = false;
}

/** One pedal in its group: a forged arm back from its shaft, bent up to an oval pad with a chequered face. */
function pedal(x: number, pad: readonly [number, number], back: number, high: number): THREE.BufferGeometry[] {
  const [w, l] = pad;
  const face = plate(Array.from({ length: 16 }, (_, i): [number, number] => { const a = (i / 16) * Math.PI * 2; return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6 * (w / 2), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.6 * (l / 2)]; }), 0, 0.009, 0.002);
  const ribs = [-0.32, -0.16, 0, 0.16, 0.32].flatMap((k) => [rib(w * 0.74, 0.0032, 0.0030, 0, k * l, 0.0098)]).concat([-0.22, 0, 0.22].map((k) => rib(0.0032, l * 0.72, 0.0030, k * w, 0, 0.0098)));
  return [
    bentTube([[x, 0, 0], [x, -0.004, -back * 0.50], [x, high - 0.026, -back * 0.86], [x, high - 0.004, -back]], 0.0098, { bend: 0.04, steps: 3, radial: 7 }),
    ...[face, ...ribs].map((g) => g.clone().rotateX(-Math.PI / 2 + 0.42).translate(x, high, -back)),
  ];
}
/** The pedals: the clutch under your left foot, the two brakes with their latch and the accelerator under your right, each on the shaft it swings on. */
export function addHartleyPedals(root: THREE.Object3D, M: HartleyMats): void {
  const P = HARTLEY_PEDALS;
  put(merged(pedal(0, [0.062, 0.092], 0.172, 0.068)), M.grey, group('clutchPedal', P.clutch, root));
  const brakes = group('brakePedals', [0, P.brakes[0][1], P.brakes[0][2]], root);
  put(merged([...P.brakes.flatMap(([x]) => pedal(x, [0.062, 0.092], 0.172, 0.068)), box(0.110, 0.0080, 0.018, (P.brakes[0][0] + P.brakes[1][0]) / 2, 0.034, -0.130, 0.002), rod([P.brakes[1][0], 0.030, -0.130], [P.brakes[1][0], 0.050, -0.130], 0.0055, 6)]), M.grey, brakes);
  put(merged(pedal(0, [0.036, 0.100], 0.140, 0.052)), M.grey, group('accelPedal', P.accel, root));
  put(merged([
    rod([0.130, P.clutch[1], P.clutch[2]], [P.clutch[0] + 0.020, P.clutch[1], P.clutch[2]], 0.0150, 10), rod([-0.130, P.clutch[1], P.clutch[2]], [P.brakes[1][0] - 0.020, P.clutch[1], P.clutch[2]], 0.0150, 10),
    rod([-0.130, P.accel[1], P.accel[2]], [P.accel[0] - 0.014, P.accel[1], P.accel[2]], 0.0095, 8), ...[1, -1].map((s) => turned([s * 0.130, P.clutch[1], P.clutch[2]], [s * 9, P.clutch[1], P.clutch[2]], [[0.034, 0], [0.034, 0.030], [0.022, 0.040], [0.0001, 0.040]], 12)),
    rod([-0.200, 0.530, -0.100], [-0.200, 0.520, -0.880], 0.0060, 6), rod([0.180, 0.530, -0.090], [0.146, 0.548, 0.050], 0.0060, 6), // the brakes' rod back to its drum, the clutch's forward to its housing
  ]), M.grey, root);
}

/** The seat: a red pressed pan with holes in it on a sprung arm from the lift's cover, a grey vinyl cushion in it and a pad behind you on two straps. */
export function addHartleySeat(root: THREE.Object3D, M: HartleyMats): void {
  const S = HARTLEY_SEAT;
  const d = S.deep / 2;
  /** Round the seat at `k` of its size: rounded at the back, narrowing to a rounded front. */
  const loop = (k: number, y: number, n = 28): Vec3[] => Array.from({ length: n + 1 }, (_, i): Vec3 => {
    const a = (i / n) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const z = Math.sign(s) * Math.abs(s) ** 0.78 * d; // + is forward
    const half = S.half[1] + (S.half[0] - S.half[1]) * ((z + d) / (2 * d)) ** 1.4;
    return [Math.sign(c) * Math.abs(c) ** 0.62 * half * k, y, S.z + z * k];
  });
  const rings = (at: readonly (readonly [number, number])[]): Vec3[][] => at.map(([k, y]) => loop(k, y));
  const closed = (r: Vec3[]): Vec3[] => r.slice(0, -1);
  const pan = rings([[0.30, S.pan - 0.024], [0.80, S.pan - 0.021], [0.96, S.pan - 0.010], [1.030, S.pan + 0.008], [1.055, S.pan + 0.012], [1.068, S.pan + 0.006], [1.062, S.pan - 0.001]]);
  put(merged([netSkin(pan, { crease: 0.7 }), netSkin(pan.map((r) => r.map(([x, y, z]): Vec3 => [x, y + 0.0022, z])), { crease: 0.7, flip: true }), capRing(closed(pan[0]), [0, -1, 0])]), M.paint, root, 'seatPan');
  put(merged(Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2 + 0.2; return new THREE.CircleGeometry(0.0110, 9).rotateX(Math.PI / 2).translate(Math.sin(a) * 0.112, S.pan - 0.0232, S.z - 0.012 + Math.cos(a) * 0.105); })), M.hole, root);
  const cushion = rings([[0.94, S.pan - 0.004], [0.995, S.pan + 0.012], [1, S.pan + 0.026], [0.975, S.pan + 0.040], [0.90, S.top - 0.003], [0.70, S.top], [0.40, S.top - 0.004], [0.18, S.top - 0.006]]);
  put(merged([netSkin(cushion, { crease: 0.8, flip: false }), capRing(closed(cushion[7]), [0, 1, 0])]), M.seat, root, 'seatCushion');
  // The pad: a slab with soft edges, leaning back.
  const B = S.pad;
  const slab = (w: number, h: number, z: number): Vec3[] => Array.from({ length: 29 }, (_, i): Vec3 => { const a = (i / 28) * Math.PI * 2; return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.45 * w, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.55 * h, z]; });
  const [w, h] = [B.w / 2, B.h / 2];
  const pad = [slab(w * 0.55, h * 0.4, 0.026), slab(w * 0.86, h * 0.78, 0.0255), slab(w * 0.97, h * 0.95, 0.018), slab(w, h, 0.004), slab(w * 0.985, h * 0.98, -0.012), slab(w * 0.94, h * 0.9, -0.018)];
  const stand = new THREE.Matrix4().makeRotationX(-B.lean).setPosition(0, B.y, B.z);
  put(merged([netSkin(pad, { crease: 0.8 }), capRing(closed(pad[0]), [0, 0, 1]), capRing(closed(pad[5]), [0, 0, -1])]).applyMatrix4(stand), M.seat, root, 'seatBack');
  const arm = 0.921;
  put(merged([
    ...[1, -1].flatMap((s) => [bentTube([[s * 0.085, S.pan - 0.012, S.z - d + 0.030], [s * 0.085, S.pan - 0.014, S.z - d - 0.040], [s * 0.085, 1.090, B.z + 0.018], [s * 0.085, 1.235, B.z - 0.036]], 0.0105, { bend: 0.03, steps: 3, radial: 7 }), hexBolt([s * 0.085, 1.205, B.z - 0.024], [s * 0.085, 1.203, B.z - 0.042], 0.0090)]),
    box(0.200, 0.030, 0.008, 0, 1.130, B.z - 0.004, 0.002),
  ]), M.paint, root);
  // What it stands on: a bracket bolted to the lift's cover, the flat arm back from it, curled up at its end, and the two springs on that.
  put(merged([box(0.130, 0.046, 0.110, 0, 0.886, -0.640, 0.005), ...[1, -1].map((s) => hexBolt([s * 0.045, 0.908, -0.640], [s * 0.045, 0.930, -0.640], 0.0100))]), M.paint, root, 'seatBracket');
  put(merged([facing([[-0.595, 0.920], [-0.595, arm - 0.012], [-0.830, arm - 0.012], [-0.900, arm - 0.008], [-0.940, arm + 0.014], [-0.952, S.pan - 0.020], [-0.942, S.pan - 0.020], [-0.932, arm + 0.022], [-0.898, arm + 0.003], [-0.830, 0.920]], -0.034, 0.068, 0.002)]), M.paint, root, 'seatArm');
  put(merged([1, -1].map((s) => springGeometry(S.pan - 0.022 - 0.919, 0.0230, 0.0045, 4).translate(s * 0.028, S.pan - 0.022, S.z + 0.010))), M.steel, root, 'seatSpring');
}
