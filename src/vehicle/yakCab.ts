import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, merged, put } from './quadPieces.ts';
import { bentTube, loftGeometry, rod, type Point } from './quadGeometry.ts';
import { boltHead, plate, printed, roundedOutline, turned } from './barPieces.ts';
import { netSkin } from './detail/plastics.ts';
import { type Vec3 } from './detail/moulded.ts';
import { decalSheet, MAKER_FOR, type SheetPlace } from './detail/decals.ts';
import { buildMirror, mirrorOffset } from './detail/mirrors.ts';
import { rounded } from './detail/parts.ts';
import { markWiper, addRainGlassBetween } from './wiperModel.ts';
import { both, facing, type YakMats } from './yakPanels.ts';
import { treadStuds } from './yakBedModel.ts';
import { onLine, YAK_CAB, YAK_DOOR, YAK_FLOOR, YAK_GRAB, YAK_ROOF, YAK_SEAT, YAK_TAIL, YAK_WING } from './yakBody.ts';

// The Yak's cab (#2344): the round-tube cage with its joints and clamps, the mesh screen behind the seat, the windscreen and roof the farm has on it, the door nets, the
// bench with its hip rails and the boxes under it, the tread-plate floor and the lamps under the bed. The numbers are yakBody.ts's.

/** Every sticker on it, off the one sheet. */
export interface YakSheet { material: THREE.Material; badge: SheetPlace; model: SheetPlace; warning: SheetPlace; plate: SheetPlace }
export function yakSheet(): YakSheet {
  const { material, places: p } = decalSheet([
    { kind: 'badge', opts: { maker: MAKER_FOR.yak } }, { kind: 'badge', opts: { maker: MAKER_FOR.yak, model: 'YAK 4010' } }, { kind: 'warning', opts: { text: 'WARNING|Wear your seat belt.|Keep your arms and legs inside.|Nobody rides in the bed.' } },
    { kind: 'label', opts: { text: '4WD DIESEL', ink: '#e9e6da', ground: '#8c1c16' } },
  ]);
  return { material, badge: p[0], model: p[1], warning: p[2], plate: p[3] };
}

/** A tube right round a hoop: up one side, across the top and down the other. */
const hoop = (foot: Vec3, head: Vec3, r: number, bend: number): THREE.BufferGeometry =>
  bentTube([foot, head, [-head[0], head[1], head[2]], [-foot[0], foot[1], foot[2]]], r, { bend, steps: 6, radial: 12 });

/** Straight bars across a flat outline ([x, y], convex), at a slant and the other way: opened-out sheet, as the real screen is. */
export function meshIn(outline: readonly (readonly [number, number])[], pitch: number, slope: number, r: number): THREE.BufferGeometry {
  const bars: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const [nx, ny] = [-s * slope, 1].map((v) => v / Math.hypot(slope, 1));
    const ds = outline.map(([x, y]) => x * nx + y * ny);
    for (let d = Math.ceil(Math.min(...ds) / pitch) * pitch; d < Math.max(...ds); d += pitch) {
      const hits: [number, number][] = [];
      outline.forEach(([x0, y0], i) => {
        const [x1, y1] = outline[(i + 1) % outline.length];
        const [a, b] = [x0 * nx + y0 * ny - d, x1 * nx + y1 * ny - d];
        if (a * b < 0) hits.push([x0 + ((x1 - x0) * a) / (a - b), y0 + ((y1 - y0) * a) / (a - b)]);
      });
      if (hits.length < 2) continue;
      const [p, q] = hits;
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const g = new THREE.PlaneGeometry(long, r * 2).rotateZ(Math.atan2(q[1] - p[1], q[0] - p[0])); // flat strands, drawn from both sides
      bars.push(g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, s * 0.0006));
    }
  }
  return merged(bars);
}

export function addYakCab(root: THREE.Object3D, M: YakMats): void {
  const C = YAK_CAB;
  const P = C.pillar;
  const legZ = (y: number): number => onLine([[P.foot[0], P.foot[1]], [P.head[0], P.head[1]]], y);
  const R = C.rear;
  // The front hoop off the mudguards, the rear one off the sills, the rails between with their sleeves, and a pad bolted down at each foot.
  const onGuard = (g: THREE.BufferGeometry, s: number): THREE.BufferGeometry => g.rotateX(0.565).translate(s * P.x, 0.902, legZ(0.902)); // lying on the mudguard's slope
  const feet = [1, -1].flatMap((s) => [
    onGuard(box(0.080, 0.036, 0.095, 0, -0.013, 0, 0.003), s), rod([s * P.x, 1.345, legZ(1.345)], [s * P.x, 1.377, legZ(1.377)], P.r + 0.004, 12), turned([s * R.x, R.foot, R.z], [s * R.x, 1, R.z], [[0.040, 0.008], [0.040, 0.018], [R.r + 0.004, 0.030], [R.r + 0.001, 0.045]], 14),
    rod([s * C.rail.x, P.head[0], P.head[1]], [s * C.rail.x, R.top, R.z], C.rail.r, 12),
    rod([s * C.rail.x, R.top, R.z + 0.020], [s * C.rail.x, R.top, R.z + 0.135], C.rail.r + 0.004, 12), rod([s * C.rail.x, P.head[0], P.head[1] - 0.02], [s * C.rail.x, P.head[0], P.head[1] - 0.10], C.rail.r + 0.0035, 12),
    box(0.050, 0.064, 0.012, s * C.rail.x, R.top, R.z + 0.046, 0.002), box(0.050, 0.064, 0.012, s * C.rail.x, R.top, R.z + 0.062, 0.002), // the clamp's two halves
  ]);
  put(merged([hoop([P.x, 0.886, legZ(0.886)], [P.x, P.head[0], P.head[1]], P.r, 0.13), hoop([R.x, R.foot, R.z], [R.x, R.top, R.z], R.r, 0.12), ...feet]), M.frame, root, 'cage');
  // The bars across the rear hoop: the one the belts hang from, and the two the seat's back is bolted to, with its ribbed black panel.
  const bars = [[1.45, 0.017], [1.135, 0.019], [0.80, 0.019]].map(([y, r]) => rod([-R.x, y, R.z], [R.x, y, R.z], r, 10));
  const pads: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) for (const y of [0.90, 1.035]) pads.push(box(0.094, 0.105, 0.016, (i - 4) * 0.118, y, R.z - 0.024, 0.006));
  put(merged([...bars, box(1.10, 0.327, 0.012, 0, 0.968, R.z - 0.012, 0.004), ...pads]), M.frame, root);
  const nuts = [-1, 1].flatMap((d) => [-0.036, 0.036].map((z) => onGuard(boltHead([d * 0.031, 0.004, z], [d * 0.031, 0.012, z], 0.007), 1)));
  put(both(merged([...nuts, boltHead([C.rail.x - 0.018, R.top + 0.030, R.z + 0.054], [C.rail.x - 0.018, R.top + 0.036, R.z + 0.054], 0.007), boltHead([C.rail.x + 0.012, R.top - 0.030, R.z + 0.067], [C.rail.x + 0.012, R.top - 0.030, R.z + 0.074], 0.007)])), M.steel, root);
  // The passenger's grab handle on the front hoop's leg.
  put(bentTube(YAK_GRAB.map(([y, back]): Point => [P.x - (back < 0 ? 0.004 : 0), y, legZ(y) + back]), 0.0105, { bend: 0.02, steps: 3, radial: 9 }), M.frame, root, 'grabHandle');

  // The screen behind the seat: a flat-bar frame with its top corners cut off, two uprights and the opened-out mesh, hung off the hoop by four straps.
  const N = C.net;
  const out: [number, number][] = [[-N.half, N.y0], [N.half, N.y0], [N.half, N.y1 - N.cut], [N.half - N.cut, N.y1], [-N.half + N.cut, N.y1], [-N.half, N.y1 - N.cut]];
  const net = put(meshIn(out, 0.021, 0.5, 0.0017).translate(0, 0, N.z), M.net, root, 'rearNet');
  net.userData.wearNookMax = 0.2;
  const bar = (a: readonly [number, number], b: readonly [number, number], w: number, past = 0.2): THREE.BufferGeometry => box(Math.hypot(b[0] - a[0], b[1] - a[1]) + w * past * 2, w, 0.009, 0, 0, 0, 0.0015).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, N.z);
  put(merged([...out.map((p, i) => bar(p, out[(i + 1) % out.length], 0.027, i === 0 ? 0.5 : 0.2)), // mitred where the corners are cut off
     ...[-0.2, 0.2].map((x) => bar([x, N.y0], [x, N.y1], 0.027)),
    ...[-1, 1].flatMap((s) => [box(0.03, 0.062, 0.006, s * 0.42, 1.868, N.z, 0.001), box(0.03, 0.006, 0.042, s * 0.42, 1.893, N.z + 0.018, 0.001), box(0.06, 0.03, 0.028, s * 0.600, 1.50, N.z + 0.014, 0.002), box(0.06, 0.03, 0.028, s * 0.600, 1.235, N.z + 0.014, 0.002)]),
  ]), M.frame, root);

  // The roof: a pressed grey panel with ribs along it and its edge folded down, on the hoops and rails.
  const ribs = [-0.44, -0.22, 0, 0.22, 0.44].flatMap((x) => [[0.50, 0.0], [0.0, -0.56]].map(([a, b]) => { const [ya, yb] = [a, b].map((z) => onLine(YAK_ROOF.map((q): [number, number] => [q.z, q.y1]), z) - 0.001); return plate([[-0.030, -0.002], [0.030, -0.002], [0.020, 0.0055], [-0.020, 0.0055]], 0, Math.hypot(a - b, ya - yb), 0.001).rotateX(-Math.atan2(ya - yb, a - b)).translate(x, yb, b); }));
  const [rw, r0, r1] = [0.69, 0.575, -0.635];
  const rim = [bentTube([[-rw, 1.918, r0], [rw, 1.918, r0], [rw, 1.918, r1], [-rw, 1.918, r1]], 0.0105, { bend: 0.055, closed: true, steps: 4, radial: 8 })]; // its edge, folded down and rolled
  put(merged([loftGeometry(YAK_ROOF, { exponent: 9, segments: 28 }), ...ribs, ...rim]), M.roof, root, 'roof');

  // The windscreen, a farm fitting: clear glass in a black frame standing on the scuttle, stayed to the front hoop, with a wiper at its foot.
  const Gl = C.glass;
  const dy = Gl.top[0] - Gl.base[0];
  const dz = Gl.top[1] - Gl.base[1];
  const lean = Math.atan2(dz, dy);
  const onGlass = (t: number, x: number): [number, number, number] => [x, Gl.base[0] + dy * t, Gl.base[1] + dz * t];
  const [pw, ph, pr] = [Gl.half, Math.hypot(dy, dz) / 2, 0.045]; // rounded at its corners, as its frame is
  const sheet = new THREE.Shape(roundedOutline(pw * 2, ph * 2, pr, 4).map(([x, y]) => new THREE.Vector2(x, y)));
  const pane = put(new THREE.ShapeGeometry(sheet), M.glass, root, 'windscreen');
  pane.position.set(...onGlass(0.5, 0));
  pane.rotation.x = lean;
  const stay = (y: number): Vec3 => [Gl.half, y, onLine([[Gl.base[0], Gl.base[1]], [Gl.top[0], Gl.top[1]]], y)];
  put(merged([
    bentTube([onGlass(0, -Gl.half), onGlass(1, -Gl.half), onGlass(1, Gl.half), onGlass(0, Gl.half)], 0.0115, { bend: 0.05, closed: true, steps: 4, radial: 8 }),
    ...[1, -1].flatMap((s) => [
      ...[1.32, 1.72].map((y) => { const p = stay(y); return rod([s * p[0], p[1], p[2]], [s * P.x, y, legZ(y)], 0.008, 7); }), rod([s * 0.45, Gl.top[0], Gl.top[1]], [s * 0.45, 1.897, Gl.top[1] - 0.01], 0.008, 7),
      box(0.05, 0.034, 0.03, s * 0.42, 1.202, 0.70, 0.003),
    ]),
  ]), M.frame, root);
  const piv = onGlass(0, -0.2);
  put(turned([piv[0], piv[1] - 0.024, piv[2]], [piv[0], piv[1] + 1, piv[2]], [[0.018, 0], [0.018, 0.010], [0.012, 0.016], [0.011, 0.034], [0.0005, 0.036]], 12), M.dark, root, 'wiperPivot');
  const wiper = new THREE.Group();
  wiper.name = 'wiper';
  wiper.position.set(piv[0], piv[1], piv[2]);
  wiper.rotation.x = lean;
  root.add(wiper);
  // In the glass's own plane, on the outside of it: the arm up from the spindle, and the blade lying along the foot, with its rubber.
  const L = Math.hypot(dy, dz);
  put(merged([rod([0, 0.004, 0.012], [0.03, 0.045, 0.020], 0.007, 7), rod([0.03, 0.045, 0.020], [0.10, 0.063, 0.017], 0.004, 6)]), M.dark, wiper, 'wiperArm');
  put(merged([rod([-0.02, 0.05, 0.0145], [0.52, 0.11, 0.0145], 0.0045, 6), rod([-0.02, 0.05, 0.0095], [0.52, 0.11, 0.0095], 0.003, 4)]), M.dark, wiper, 'wiperBlade');
  markWiper(wiper, 2.2); // from lying along the foot, up past upright and over towards the driver's pillar
  addRainGlassBetween(root, { foot: [Gl.base[1], Gl.base[0]], top: [Gl.top[1], Gl.top[0]], halfFoot: Gl.half, halfTop: Gl.half });
  if (L < 0.5) throw new RangeError('yakCab: the windscreen is too short for its wiper');
  // The mirrors on the front hoop's legs: the kit's glass on its arm, in a deep black moulded shell with a socket for the arm.
  for (const s of [-1, 1]) {
    const m = buildMirror('arm', { side: s, w: 0.25, h: 0.16 });
    const [mx, my, mz] = mirrorOffset('arm', s);
    for (const o of m.children) {
      if (!(o instanceof THREE.Mesh) || o.name === 'mirrorGlass') continue;
      o.material = M.plastic;
      if (o.name === 'mirrorArm') o.geometry = bentTube([[0, 0, 0], [s * 0.10, 0, mz + 0.020], [mx, 0.01, mz + 0.020], [mx, my - 0.115, mz + 0.020]], 0.0075, { bend: 0.03, steps: 3, radial: 7 }); // in from below, so it crosses nothing of the glass
      if (o.name === 'mirrorHousing') o.geometry = merged([rounded(0.284, 0.194, 0.070, 0.026, 1).translate(mx, my, mz + 0.035), box(0.050, 0.060, 0.040, 0, 0, 0, 0.004).translate(mx, my - 0.105, mz + 0.020)]);
    }
    m.scale.setScalar(0.5);
    m.position.set(s * P.x, 1.36, legZ(1.36));
    root.add(m);
  }
}

/** The lamps under the bed's back corners: each a red block on the bar across the frame, its indicator outermost, the brake and tail lamp, and the reverse lamp inside. */
export function addYakTail(root: THREE.Object3D, M: YakMats): void {
  const T = YAK_TAIL;
  put(merged([box(T.plateW, 0.030, 0.010, 0, T.y + 0.052, T.z + 0.030, 0.002), ...[1, -1].flatMap((s) => [box(0.12, 0.10, 0.008, s * T.x, T.y + 0.002, T.z + 0.029, 0.002), box(0.03, 0.03, 0.09, s * 0.42, T.y + 0.045, T.z + 0.07, 0.003), box(0.022, 0.335, 0.030, s * 0.42, T.y - 0.1275, T.z + 0.10, 0.003)])]), M.frame, root, 'tailPlate');
  for (const s of [1, -1]) {
    put(box(T.housing, 0.092, 0.046, s * T.x, T.y, T.z, 0.010), M.plastic, root, 'tailHousing');
    const lens = (name: string, mat: THREE.Material, off: number): void => { put(merged([box(0.060, 0.076, 0.022, s * (T.x + off), T.y, T.z - 0.026, 0.006), box(0.052, 0.010, 0.004, s * (T.x + off), T.y, T.z - 0.038, 0.001)]), mat, root, name); };
    lens('tailIndicator', M.indicator, 0.063);
    lens('tailLens', M.tail, 0);
    lens('tailReverse', M.reverse, -0.063);
  }
}

/** An outline with every corner cut off `by` metres along each side, to lie inside a frame bent round it. */
function cutCorners(outline: readonly (readonly [number, number])[], by: number): [number, number][] {
  return outline.flatMap((p, i) => [outline[(i + outline.length - 1) % outline.length], outline[(i + 1) % outline.length]].map((q): [number, number] => {
    const k = by / Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  }));
}

/** The door nets, hinged on the wings' back edges and swinging out, their latches on the rear hoop. */
export function addYakDoors(root: THREE.Object3D, M: YakMats): { left?: THREE.Group; right?: THREE.Group } {
  const D = YAK_DOOR;
  const length = D.front - D.rear;
  const h = D.y1 - D.y0;
  const out: { left?: THREE.Group; right?: THREE.Group } = {};
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.name = s > 0 ? 'doorNetLeft' : 'doorNetRight';
    g.userData.keep = true;
    g.position.set(s * D.x, D.y0, D.front);
    // In the door's own frame: -z along it from its hinges at the front, +y up. Its top runs down to the front, as the wing it meets does.
    const low = h - 0.16;
    const shape: [number, number][] = [[0, 0], [length, 0], [length, h], [0.30, h], [0, low]]; // [back from the hinge, up]
    put(meshIn(cutCorners(shape, 0.032), 0.030, 0.5, 0.0019).rotateY(Math.PI / 2), M.net, g, 'doorNetMesh');
    const tube = bentTube(shape.map(([b, y]): Point => [0, y, -b]), 0.0115, { bend: 0.05, closed: true, steps: 3, radial: 8 });
    put(merged([tube, rod([0, 0, -length * 0.55], [0, h, -length * 0.55], 0.009, 7)]), M.frame, g, 'doorNetFrame');
    put(merged([box(0.022, 0.05, 0.05, 0, h * 0.55, -length - 0.004, 0.004), rod([s * 0.008, h * 0.55, -length + 0.02], [s * 0.034, h * 0.55, -length + 0.02], 0.006, 8), rod([s * 0.034, h * 0.55 - 0.02, -length + 0.02], [s * 0.034, h * 0.55 + 0.02, -length + 0.02], 0.007, 8)]), M.steel, g, 'doorLatch');
    for (const y of [0.05, low - 0.05]) put(merged([rod([0, y - 0.028, 0.012], [0, y + 0.028, 0.012], 0.0105, 8), box(0.008, 0.044, onLine(YAK_WING.back, D.y0 + y) - D.front - 0.004, -s * 0.007, y, (onLine(YAK_WING.back, D.y0 + y) - D.front) / 2 + 0.006, 0.002)]), M.steel, g, 'doorHinge');
    root.add(g);
    out[s > 0 ? 'left' : 'right'] = g;
  }
  return out;
}

/** The floor in tread plate with the toe board up to the dash, the bench, its hip rails and the two boxes under it. */
export function addYakSeat(root: THREE.Object3D, M: YakMats): void {
  const F = YAK_FLOOR;
  put(merged([box(1.24, 0.024, 1.08, 0, F - 0.013, 0.03, 0.003), treadStuds(1.18, 0.50, 0.055).translate(0, F - 0.001, 0.305)]), M.floor, root, 'floor');
  const toe = [[F, 0.56], [0.62, 0.592], [0.76, 0.612], [0.88, 0.625]].map(([y, z]): Vec3[] => [[-0.615, y, z], [0, y, z], [0.615, y, z]]);
  put(merged([netSkin(facing(toe, [0, 0, -1])), box(1.23, 0.30, 0.004, 0, 1.01, 0.728), ...[-0.42, 0, 0.42].map((x) => box(0.014, 0.40, 0.012, x, 0.65, 0.592, 0.002).rotateX(0))]), M.dark, root);
  // The cushion and the back, padded, with a welt round each where the cover is sewn.
  const S = YAK_SEAT;
  const deep = S.front - S.back;
  const cushion = loftGeometry([[0, 0.90, 0.030, 0.040], [0.012, 0.975, 0.012, 0.018], [0.045, 1, 0, 0.004], [0.14, 1, 0, 0], [deep * 0.5, 1, 0, 0.004], [deep - 0.09, 1, 0, 0], [deep - 0.035, 0.99, 0.002, 0.006], [deep - 0.010, 0.965, 0.016, 0.026], [deep, 0.90, 0.036, 0.050]].map(([z, w, lo, hi]) => ({ z: S.back + z, w: S.half * 2 * w, y0: S.under + lo, y1: S.top - hi })), { exponent: 13, segments: 32 });
  put(cushion, M.seat, root, 'seatCushion');
  const B = S.rest;
  const tall = B.y1 - B.y0;
  const back = loftGeometry([[0, 0.93, 0.024], [0.012, 0.98, 0.010], [0.045, 1, 0.001], [tall * 0.5, 1, 0], [tall - 0.05, 1, 0.001], [tall - 0.014, 0.985, 0.010], [tall, 0.94, 0.026]].map(([z, w, inn]) => ({ z, w: S.half * 2 * w, y0: inn, y1: B.thick - inn })), { exponent: 13, segments: 32 });
  const lie = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-Math.PI / 2 - B.lean).translate(0, B.y0, B.z - 0.009 - B.thick * 0 + 0.024);
  put(lie(back.translate(0, -B.thick, 0).scale(1, -1, 1).scale(1, -1, 1)), M.seat, root, 'seatBack');
  const welt = (w: number, a: number, b: number, y: number): Point[] => [[-w, y, a], [w, y, a], [w, y, b], [-w, y, b]];
  put(merged([bentTube(welt(S.half - 0.003, S.back + 0.008, S.front - 0.004, S.top - 0.030), 0.0036, { bend: 0.03, closed: true, steps: 3, radial: 5 })]), M.dark, root, 'seatSeams');
  // Under it: a black box at each end with pressed louvres, a panel between, and the battery behind the left one.
  const end = (s: number): THREE.BufferGeometry[] => [
    box(0.245, S.box - F, 0.36, s * 0.532, (S.box + F) / 2, -0.115, 0.010), ...[0.468, 0.505].map((y) => box(0.010, 0.012, 0.24, s * 0.655, y, -0.10, 0.004)), ...[0.468, 0.505].map((y) => box(0.17, 0.012, 0.010, s * 0.54, y, 0.066, 0.004)),
  ];
  // (the last piece is the socket the drive cover's cooling duct plugs into)
  put(merged([...end(1), ...end(-1), box(0.84, S.under - F, 0.02, 0, (S.under + F) / 2, 0.02, 0.004), box(1.10, 0.03, 0.40, 0, S.under - 0.012, -0.18, 0.004), ...[-0.24, 0, 0.24].map((x) => box(0.15, 0.09, 0.008, x, 0.515, 0.031, 0.006)), box(0.2, 0.13, 0.14, 0.4, 0.515, -0.2, 0.006),
    turned([0.3, 0.6, -0.436], [0.3, 0.6, 1], [[0.0005, 0.012], [0.034, 0.012], [0.036, 0], [0.043, 0.003], [0.043, 0.062], [0.0005, 0.064]], 16)]), M.plastic, root, 'seatBase');
  put(merged([-0.15, -0.25].map((z) => rod([0.4, 0.575, z], [0.4, 0.594, z], 0.010, 8))), M.steel, root);
  // The filler on the right-hand box: its neck and the black cap you turn off.
  put(merged([rod([-0.648, 0.522, -0.02], [-0.664, 0.522, -0.02], 0.033, 16), turned([-0.662, 0.522, -0.02], [-1, 0.522, -0.02], [[0.029, 0], [0.030, 0.004], [0.030, 0.020], [0.026, 0.025], [0.0005, 0.026]], 14), ...[0, 1, 2, 3, 4, 5].map((i) => box(0.018, 0.006, 0.008, -0.674, 0, 0.030, 0.001).rotateX((i * Math.PI) / 3).translate(0, 0.522, -0.02))]), M.dark, root, 'fillerCap');
  // The hip rail at each end, looped round off the rear hoop.
  const z = YAK_CAB.rear.z;
  const rail: Point[] = [[0.632, 1.055, z], [0.622, 1.032, -0.33], [0.615, 0.955, -0.225], [0.615, 0.860, -0.225], [0.622, 0.800, -0.32], [0.632, 0.768, z]];
  put(both(bentTube(rail, 0.0155, { bend: 0.055, steps: 4, radial: 10 })), M.frame, root, 'hipRail');
  
}

/** The stickers on the body and in the cab that nothing asks for by name, off the one sheet. */
export function addYakStickers(root: THREE.Object3D, sheet: YakSheet, out: (y: number) => number): void {
  const side = [1, -1].map((s) => printed(sheet.model, 0.135, 0, 0, 0).rotateX(-0.02).rotateY((s * Math.PI) / 2 + s * 0.127).translate(s * out(0), 1.03, 0.85));
  put(mergeGeometries(side), sheet.material, root, 'modelName').userData.wearNookMax = 0.12;
}
