import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lathe, rod, bentTube } from './quadGeometry.ts';
import { box, laid, merged, pair, put } from './quadPieces.ts';
import { hexBolt, plate, rib, roundedOutline, turned } from './barPieces.ts';
import { bothSides, fairLine, fairNet, netSkin, thinPanel, turnedEdge, type Net } from './detail/plastics.ts';
import { partMark } from './partMarks.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { decalSheet, MAKER_FOR, type SheetPlace } from './detail/decals.ts';
import { trimScale } from './detail/trim.ts';
import { numberPlate, curvedPlate } from '../world/kits/numberPlates.ts';
import {
  PLOVER_BARS_AT, PLOVER_CARRIER, PLOVER_FRONT_FENDER, PLOVER_FRONT_PLATE, PLOVER_HORN, PLOVER_PANEL, PLOVER_REAR_FENDER, PLOVER_SEAT, PLOVER_TAIL, PLOVER_TANK, PLOVER_TOOLBOX, type GuardArc,
} from './ploverBody.ts';

// The old bike's pressed steel and leather (#2340), drawn through the points ploverBody.ts measured: the tank with its cream sides, the two mudguards, the
// saddle, the toolbox, the carrier and the plates.

/** The cream of the tank's sides, and the red line round them. */
const CREAM = '#e9e1c8';
const RED = '#a8241c';
/** The thin gold line painted round the cream, a finger's width out from it. */
const GOLD = '#c8a24c';

// Tank -------------------------------------------------------------------------

/** The tank's left half as a net, from its tail forward and from its ridge down round to the middle underneath. */
export function tankNet(): Net {
  const shape: readonly (readonly [number, number])[] = [[0.62, 0.075], [0.86, 0.20], [0.975, 0.36], [1, 0.52], [0.985, 0.72], [0.90, 0.90], [0.74, 0.985], [0.40, 1]]; // of the half width, and down from the top
  const rows = PLOVER_TANK.stations.map(({ z, y1, w, y0 }): Vec3[] => [
    [0, y1 + 0.002, z], [Math.min(0.019, w * 0.3), y1 + 0.0015, z], [Math.min(0.0225, w * 0.36), y1 - 0.0025, z], // the band down its middle, standing a little proud between its two seams
    ...shape.map(([k, down]): Vec3 => [w * k, y1 - (y1 - y0) * down, z]), [0, y0, z],
  ]);
  const end = ([, y, z]: readonly number[]): Vec3[] => rows[0].map((p, j): Vec3 => [p[0] * 0.02 * (j % 2), y, z]);
  return [end(PLOVER_TANK.tail), ...rows, end(PLOVER_TANK.nose)];
}
const fineTank = (): Net => fairNet(tankNet(), { along: 2, across: 1, sharpCols: [1, 2] });

const PANEL_BOX = { z0: -0.056, z1: 0.234, y0: 0.644, y1: 0.776 } as const;

/** The cream on one side: a skin over just as much of the tank as its outline takes in, 1.3 mm off it, with the picture of it stretched to its place. The point is to the back on both sides. */
function creamSkin(tank: THREE.Mesh, s: number, outline: readonly (readonly [number, number])[], { u, v }: SheetPlace): THREE.BufferGeometry {
  const B = PANEL_BOX;
  const [cols, rows] = [16, 5];
  const [x0, x1] = [Math.min(...outline.map((p) => p[0])), Math.max(...outline.map((p) => p[0]))];
  const span = (x: number): [number, number] => { // how far up and down the outline goes there
    const ys: number[] = [];
    outline.forEach(([a, ya], i) => { const [b, yb] = outline[(i + 1) % outline.length]; if (a !== b && (x - a) * (x - b) <= 0) ys.push(ya + ((yb - ya) * (x - a)) / (b - a)); });
    return [Math.min(...ys), Math.max(...ys)];
  };
  const ray = new THREE.Raycaster();
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const across = 0.5 + s * position.getX(i); // from its front back, whichever side it is seen from
    const x = x0 + (x1 - x0) * Math.min(0.999, Math.max(0.001, across));
    const [top, foot] = span(x);
    const y = top + (foot - top) * (0.5 - position.getY(i));
    ray.set(new THREE.Vector3(s * 0.4, B.y1 - y * (B.y1 - B.y0), B.z1 - x * (B.z1 - B.z0)), new THREE.Vector3(-s, 0, 0));
    const hit = ray.intersectObject(tank, false)[0];
    if (!hit) throw new TypeError('ploverPanels: the cream hangs over the tank’s edge');
    position.setXYZ(i, hit.point.x + s * 0.0013, hit.point.y, hit.point.z);
    uv.setXY(i, u[0] + x * (u[1] - u[0]), v[1] - y * (v[1] - v[0]));
  }
  g.computeVertexNormals();
  return g;
}

/** The maker's transfer in the middle of the toolbox's lid, from its place on the tank's sheet. */
function toolboxCrest({ u, v }: SheetPlace): THREE.BufferGeometry {
  const { x, y, z } = PLOVER_TOOLBOX;
  const g = new THREE.PlaneGeometry(0.034, 0.051).rotateY(-Math.PI / 2).translate(x - 0.0010, y + 0.004, z);
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u[0] + uv.getX(i) * (u[1] - u[0]), v[0] + uv.getY(i) * (v[1] - v[0]));
  return g;
}

/** Flat on the tank, the cream and the badge would count as a crevice all over and be buried in dried mud, as a number plate would (numberPlates.ts). */
const NOOK = 0.12;

/** The gold line on one side of the tank: a ribbon 2.4 mm wide laid round the cream's outline, 17 mm out from it at the front and closing in on its point at the back. */
function goldLine(tank: THREE.Mesh, s: number, outline: readonly (readonly [number, number])[], gold: readonly [number, number]): THREE.BufferGeometry {
  const B = PANEL_BOX;
  const pts = outline.map(([x, y]): [number, number] => [B.z1 - x * (B.z1 - B.z0), B.y1 - y * (B.y1 - B.y0)]).filter((_, i) => i % 2 === 0);
  const area = pts.reduce((a, [z, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return a + z * v - u * y; }, 0);
  const ray = new THREE.Raycaster();
  const at = (i: number, more: number): number[] => {
    const [[z0, y0], [z, y], [z1, y1]] = [pts[(i + pts.length - 1) % pts.length], pts[i % pts.length], pts[(i + 1) % pts.length]];
    const k = (Math.sign(area) * (Math.min(0.017, 0.006 + (z - B.z0) * 0.09) + more)) / (Math.hypot(z1 - z0, y1 - y0) || 1);
    ray.set(new THREE.Vector3(s * 0.4, y - (z1 - z0) * k, z + (y1 - y0) * k), new THREE.Vector3(-s, 0, 0));
    const hit = ray.intersectObject(tank, false)[0];
    if (!hit?.face) throw new TypeError('ploverPanels: the gold line runs off the tank');
    return hit.point.addScaledVector(hit.face.normal, 0.0008).toArray();
  };
  const position = pts.flatMap((_, i) => { const [a, b, c, d] = [at(i, 0), at(i + 1, 0), at(i + 1, 0.0024), at(i, 0.0024)]; return s * area > 0 ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c]; });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap(() => Array.from({ length: 6 }, () => gold).flat()), 2));
  g.computeVertexNormals();
  return g;
}

/** The tank, its cap off to the left, the cream on each side and the maker's badge on it. */
export function addPloverTank(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const tank = put(bothSides(netSkin(fineTank(), { crease: 0.7 })), paint, root, 'tank');
  tank.updateMatrixWorld(true);
  const down = new THREE.Raycaster(new THREE.Vector3(PLOVER_TANK.cap.x, 2, PLOVER_TANK.cap.z), new THREE.Vector3(0, -1, 0)).intersectObject(tank, false)[0];
  if (!down) throw new TypeError('ploverPanels: the cap is off the tank');
  const top = down.point.y;
  const cap = put(merged([
    turned([0, -0.010, 0], [0, 1, 0], [[0.0225, 0], [0.0225, 0.011], [0.0300, 0.012], [0.0310, 0.015], [0.0310, 0.020], [0.0290, 0.0235], [0.0001, 0.0245]], 16),
    ...Array.from({ length: 10 }, (_, i) => rib(0.0030, 0.0060, 0.0060, 0.0300, 0.0080, 0).applyMatrix4(new THREE.Matrix4().makeRotationY((i / 10) * Math.PI * 2))),
  ]), MAT.chrome, root, 'tankCap');
  cap.position.set(PLOVER_TANK.cap.x, top, PLOVER_TANK.cap.z);
  cap.rotation.z = -0.16;
  const B = PANEL_BOX;
  const [wide, high] = [B.z1 - B.z0, B.y1 - B.y0];
  // The cream to its measured outline, seen from the left with its front at the picture's left, and the badge, printed on the one sheet.
  const round = fairLine([...PLOVER_PANEL, PLOVER_PANEL[0]].map(([z, y]): Vec3 => [(B.z1 - z) / wide, (B.y1 - y) / high, 0]), 4).slice(1).map(([x, y]): [number, number] => [x, y]);
  const { material, places: [cream, badge, crest, stripe] } = decalSheet([{ kind: 'panel', opts: { points: round, shape: wide / high, colours: [CREAM, RED] } }, { kind: 'badge', opts: { maker: MAKER_FOR.plover, model: 'Plover' } }, { kind: 'crest', opts: { maker: MAKER_FOR.plover } }, { kind: 'stripes', opts: { colours: [GOLD, GOLD] } }]);
  const gold = [0.2, stripe.v[1] - 0.3 * (stripe.v[1] - stripe.v[0])] as const; // the middle of a band of it
  const words = 0.088;
  for (const s of [1, -1]) {
    const on = (size: readonly [number, number], y: number, z: number, steps: readonly [number, number], { u, v }: SheetPlace, off: number): THREE.BufferGeometry => {
      const g = laid(size, tank, [s * 0.4, y, z], [-s, 0, 0], [0, 0, -s], steps, { across: u, crop: v });
      if (!g) throw new TypeError('ploverPanels: a panel hangs over the tank’s edge');
      return g.translate(-s * off, 0, 0); // (it is laid 2 mm off)
    };
    const line = goldLine(tank, s, round, gold);
    put(mergeGeometries([creamSkin(tank, s, round, cream).toNonIndexed(), line, ...(s < 0 ? [toolboxCrest(crest).toNonIndexed()] : [])]), material, root, 'tankPanel').userData.wearNookMax = NOOK; // (the toolbox's transfer is off the same sheet, so in the same draw)
    Object.assign(put(on([words, words / badge.shape], 0.709, 0.122, [6, 2], badge, -0.0008), material, root, 'badge'), { renderOrder: 1 }).userData.wearNookMax = NOOK; // after the cream it is on, whose place its clear edge would take from some sides
  }
}

// Mudguards --------------------------------------------------------------------

const DEG = Math.PI / 180;
/** A mudguard's left half as a net, from its foot at the back forward and from the crown out over the shoulder and down the valance. `ridge` is a seam either side of the crown. */
export function guardNet({ y, z, rows }: GuardArc, ridge = false): Net {
  return rows.map(([deg, crown, lip, half]): Vec3[] => {
    const at = (x: number, r: number): Vec3 => [x, y + Math.cos(deg * DEG) * r, z + Math.sin(deg * DEG) * r];
    const over: readonly (readonly [number, number])[] = ridge ? [[0, 0], [0.030, 0.003], [0.0335, 0.0085], [half * 0.88, 0.026], [half, 0.052]] : [[0, 0], [half * 0.45, 0.0045], [half * 0.80, 0.0175], [half * 0.97, 0.036], [half, 0.052]];
    const low = Math.min(crown - lip - 0.004, 0.052);
    return [...over.map(([x, d]) => at(x, crown - Math.min(d, low))), at(half, (Math.max(crown - 0.056, lip + 0.002) + lip) / 2), at(half - 0.0005, lip)];
  });
}
/** The panel itself: the pressing, its edges turned under. */
const guard = (arc: GuardArc, ridge: boolean): THREE.BufferGeometry => {
  const net = fairNet(guardNet(arc, ridge), { along: 2, across: 1, sharpCols: ridge ? [1, 2] : [] });
  return bothSides(thinPanel(net, { edges: ['first', 'last', 'end'], thick: 0.0022, back: 0.006 }));
};
/** How far out a mudguard's side stands, `deg` round it. */
function valance({ rows }: GuardArc, deg: number): number {
  const i = Math.max(1, rows.findIndex(([d]) => d >= deg));
  const [a, b] = [rows[i - 1], rows[i]];
  return a[3] + ((b[3] - a[3]) * (deg - a[0])) / (b[0] - a[0]);
}
/** A point on a mudguard's arc. */
const onArc = ({ y, z }: GuardArc, deg: number, r: number, x: number): Vec3 => [x, y + Math.cos(deg * DEG) * r, z + Math.sin(deg * DEG) * r];

/** The front mudguard with its stays and its two curved plates, in the bars' frame: it turns with them, and the wheel rises into it. `forkAt` is a point on the left leg's axis. */
export function addPloverFrontFender(bars: THREE.Object3D, MAT: MatSet, paint: THREE.Material, reg: string, forkAt: (y: number) => Vec3): void {
  const [, oy, oz] = PLOVER_BARS_AT;
  const F = PLOVER_FRONT_FENDER;
  const here = <G extends THREE.BufferGeometry>(g: G): G => g.translate(0, -oy, -oz);
  put(here(guard(F, false)), paint, bars, 'frontFender');
  const [front, back] = [onArc(F, 15.4, 0.3460, 0.0640), onArc(F, -86, 0.345, 0.0625)];
  const [fx, fy, fz] = forkAt(0.545);
  const lug: Vec3 = [fx + 0.017, fy, fz];
  const stays = [front, back].flatMap((p) => pair([p, [0.078, p[1] + (fy - p[1]) * 0.5, p[2] + (fz - p[2]) * 0.5], [lug[0] + 0.001, lug[1], lug[2]]], 0.0052, { bend: 0.05, steps: 2, radial: 6 }));
  stays.push(...[1, -1].map((s) => rod([s * 0.024, 0.668, 0.450], [s * 0.024, 0.728, 0.452], 0.0085, 6))); // the bridge's two posts, down to the crown
  put(here(merged(stays)), paint, bars);
  const bolts = [1, -1].flatMap((s) => [
    ...[front, back].map(([x, y, z]) => hexBolt([s * (x - 0.004), y, z], [s * (x + 0.0095), y, z], 0.0068)), hexBolt([s * (fx + 0.010), lug[1], lug[2]], [s * (lug[0] + 0.010), lug[1], lug[2]], 0.0070),
    // The crown's two bolts to the bridge between the legs, and a block that carries it.
    hexBolt([s * 0.024, 0.724, 0.452], [s * 0.024, 0.736, 0.452], 0.0065),
  ]);
  put(here(merged(bolts)), MAT.steel, bars).userData.farOff = true;
  const P = PLOVER_FRONT_PLATE;
  const faces: THREE.Object3D[] = [];
  for (const s of [1, -1]) {
    const plateOn = curvedPlate(reg, { inner: P.inner, outer: P.outer, from: P.from * DEG, to: P.to * DEG, side: s, out: (a) => valance(F, a / DEG) + 0.0022 });
    plateOn.position.set(0, F.y - oy, F.z - oz);
    bars.add(plateOn);
    faces.push(...plateOn.children);
  }
  const [near, far] = faces;
  if (near instanceof THREE.Mesh && far instanceof THREE.Mesh) far.material = near.material; // the same picture on both
}

/** The rear mudguard, the carrier over it, and at its tail the black plate with the lamp at its top. */
export function addPloverRear(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, reg: string): void {
  const F = PLOVER_REAR_FENDER;
  put(guard(F, true), paint, root, 'rearFender');
  const C = PLOVER_CARRIER;
  const [[z0, y0], [z1, y1]] = [C.front, C.rear];
  const flat = (k: number, x: number): Vec3 => [x, y0 + (y1 - y0) * k, z0 + (z1 - z0) * k];
  const loop: Vec3[] = [flat(0.02, 0), flat(0, C.w * 0.72), flat(0.30, C.w), flat(1, C.w), flat(1, 0)];
  put(merged([
    ...pair(loop, 0.0055, { bend: 0.028, steps: 2, radial: 6 }),
    ...[0.36, 0.68].map((k) => rod(flat(k, -C.w), flat(k, C.w), 0.0046, 6)),
    // Its feet, two at the front and two at the back down to the mudguard, and the stays from the columns to its tail.
    ...[1, -1].map((s) => rod([s * 0.034, y0 - 0.001, z0 - 0.008], [s * 0.028, 0.619, -0.414], 0.0045, 6)), ...[1, -1].flatMap((s) => [bentTube([flat(0.80, s * 0.093), [s * 0.074, 0.705, -0.735], [s * 0.050, 0.676, -0.742]], 0.0045, { bend: 0.02, steps: 2, radial: 6 })]),
    ...pair([[0.081, 0.405, -0.600], [0.071, 0.408, -0.700], [0.058, 0.394, -0.964]], 0.0060, { bend: 0.04, steps: 2, radial: 6 }),
  ]), paint, root);
  // The bracket off the mudguard's back, and the plate on it: a lamp's nose at the top, broad below, leaning with its foot out.
  const T = PLOVER_TAIL;
  const lean = new THREE.Matrix4().makeRotationX(T.lean).setPosition(...T.plate);
  const backing: [number, number][] = [[-0.106, -0.082], [-0.098, -0.090], [0.098, -0.090], [0.106, -0.082], [0.106, 0.066], [0.098, 0.082], [0.040, 0.148], [0.026, 0.156], [-0.026, 0.156], [-0.040, 0.148], [-0.098, 0.082], [-0.106, 0.066]];
  put(plate(backing, 0.0018, 0.0036, 0.0010).applyMatrix4(lean), MAT.plastic, root, 'numberPlate');
  put(merged([
    ...[1, -1].map((s) => rod([s * 0.080, 0.050, 0.006], [s * 0.080, 0.050, -0.0010], 0.0050, 6).applyMatrix4(lean)), rod([0, T.lamp[1], T.lamp[2] + 0.016], [0, T.lamp[1], T.lamp[2] - 0.002], 0.0120, 8), // its bolts from behind, and the lamp's boss
    box(0.052, 0.0040, 0.120, 0, 0.638, -0.925, 0.001), box(0.046, 0.0700, 0.0040, 0, 0.606, -0.984, 0.001),
    bentTube([[0.030, 0.460, -1.010], [0.030, 0.420, -1.000], [0.030, 0.400, -0.985]], 0.0045, { bend: 0.01, steps: 2, radial: 5 }), bentTube([[-0.030, 0.460, -1.010], [-0.030, 0.420, -1.000], [-0.030, 0.400, -0.985]], 0.0045, { bend: 0.01, steps: 2, radial: 5 }),
  ]), paint, root);
  put(merged([...[1, -1].flatMap((s) => [hexBolt([s * 0.016, 0.632, -0.892], [s * 0.016, 0.648, -0.890], 0.0062), hexBolt([s * 0.046, 0.394, -0.963], [s * 0.0675, 0.394, -0.963], 0.0082), rib(0.0100, 0.0040, 0.0100, s * 0.053, 0.6795, -0.742)])]), MAT.steel, root).userData.farOff = true;
  const [, ly, lz] = T.lamp;
  const out: Vec3 = [0, ly + Math.sin(T.lean), lz - Math.cos(T.lean)];
  const foot: Vec3 = [0, ly, lz];
  put(turned(foot, out, [[0.0001, -0.004], [0.0300, -0.004], [0.0305, 0.004], [0.0290, 0.010], [0.0270, 0.012], [0.0001, 0.012]], 20), MAT.chrome, root, 'tailHousing');
  put(turned(foot, out, [[0.0270, 0.0115], [0.0270, 0.030], [0.0245, 0.036], [0.0120, 0.0395], [0.0001, 0.040]], 18), MAT.tail, root, 'tailLight');
  const rear = numberPlate(reg, { end: 'rear', shape: 'bike' });
  rear.applyMatrix4(new THREE.Matrix4().makeRotationX(T.lean).setPosition(...T.plate).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(0, -0.004, 0.0014)));
  root.add(rear);
}

// Saddle, toolbox, horn ----------------------------------------------------------

/** The saddle's left half from its tail forward, from the middle out over the edge and down the skirt. */
export const seatNet = (): Net => PLOVER_SEAT.slice().reverse().map(({ z, w, y0, y1 }): Vec3[] => [
  [0, y1 - 0.003, z], [w * 0.45, y1, z], [w * 0.80, y1 - 0.003, z], [w * 0.96, y1 - 0.011, z], [w, y1 - 0.021, z],
  [w * 0.972, y1 - 0.0235, z], [w * 1.004, y1 - 0.0265, z], [w * 0.985, y0 - 0.003 * (1 + Math.sin(z * 95)), z], // the stitched seam where the skirt is sewn to the top, and the skirt's foot, not quite straight
]);

/**
 * Seventy years' dirt (#2340): every piece in one of `aged` a little browner and darker low down and on its undersides, and clouded in patches, as shades on its
 * points, so it costs no draw and no triangle. `up` is how high its own origin stands off the ground.
 */
export function ageBike(root: THREE.Object3D, aged: readonly THREE.Material[], up = 0): void {
  root.updateMatrixWorld(true);
  const [p, n] = [new THREE.Vector3(), new THREE.Vector3()];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material) || !aged.includes(o.material)) return;
    const g: THREE.BufferGeometry = o.geometry;
    const { position, normal } = g.attributes;
    const shades = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      n.fromBufferAttribute(normal, i).transformDirection(o.matrixWorld);
      const low = THREE.MathUtils.smoothstep(0.62 - up - p.y, 0, 0.45);
      const under = Math.max(0, -n.y);
      const cloud = Math.sin(p.x * 23 + p.z * 11) * Math.sin(p.y * 19 - p.z * 17 + 1.3) * 0.5 + 0.5;
      const dirt = Math.min(1, low * (0.45 + 0.35 * cloud) + under * 0.35 + cloud * 0.10);
      shades.set([1 - dirt * 0.46, 1 - dirt * 0.54, 1 - dirt * 0.64], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(shades, 3));
  });
}

/** The saddle: black leather over a pan, its skirt riveted along its foot; and the toolbox and the horn under it. */
export function addPloverSaddle(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, seatMat: THREE.Material): void {
  const net = fairNet(seatNet(), { along: 2, across: 1, sharpCols: [5, 6] });
  // Its nose and its tail are rolled down to the skirt's foot.
  const close = (row: readonly Vec3[], dz: number): THREE.BufferGeometry => netSkin([row, row.map(([x, y, z]): Vec3 => [x * 0.985, y - (y - row[row.length - 1][1]) * 0.45, z + dz]), row.map(([x, , z]): Vec3 => [x * 0.94, row[row.length - 1][1], z + dz * 0.8])], { flip: dz < 0 });
  const cover = bothSides(mergeGeometries([netSkin(net, { crease: 0.45 }), turnedEdge(net, 'end', { thick: 0.003, back: 0.012 }), close(net[0], -0.008), close(net[net.length - 1], 0.008)]));
  const at = cover.attributes.position;
  const round = Array.from({ length: at.count }, (_, i) => [at.getX(i) + Math.sign(at.getX(i)) * (0.71 - at.getY(i)), at.getZ(i)]).flat(); // the hide's creases, over the top and on down the skirt
  put(trimScale(cover.setAttribute('uv', new THREE.Float32BufferAttribute(round, 2)), 'vinyl'), seatMat, root, 'seat');
  const pan = PLOVER_SEAT.slice(1, -1);
  const edge = pan.map(({ z, w }): [number, number] => [w * 0.96, z]);
  put(merged([
    plate([...edge, ...edge.slice().reverse().map(([x, z]): [number, number] => [-x, z])].map(([x, z]): [number, number] => [x, -z]), 0, 0.005, 0.001).rotateX(-Math.PI / 2).translate(0, 0.655, 0),
    box(0.034, 0.030, 0.050, 0, 0.640, -0.118, 0.004),
  ]), MAT.plastic, root);
  put(merged([...[0.30, 0.62, 0.92].flatMap((k) => [1, -1].map((s) => { const [a, b] = [PLOVER_SEAT[4], PLOVER_SEAT[5]]; const [w, z] = [a.w + (b.w - a.w) * k, a.z + (b.z - a.z) * k - 0.012]; return new THREE.SphereGeometry(0.0055, 5, 4).scale(0.6, 1, 1).translate(s * (w * 0.978), 0.645, z); })),
    ...[-0.075, 0.075].map((x) => new THREE.SphereGeometry(0.0055, 5, 4).scale(1, 1, 0.6).translate(x, 0.652, -0.3835))]), MAT.steel, root).userData.farOff = true;
  const B = PLOVER_TOOLBOX;
  const lid = (w: number, h: number, r: number, n = 4): [number, number][] => roundedOutline(w, h, r, n, [B.z, B.y]);
  const facing = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)); // [z, y] out of the bike's right side
  put(merged([
    plate(lid(B.w, B.h, 0.030), -B.x - 0.026, 0.026, 0.009).applyMatrix4(facing), plate(lid(B.w - 0.004, B.h - 0.004, 0.028, 2), -B.x - B.deep, B.deep - 0.020, 0).applyMatrix4(facing),
    box(0.014, 0.040, 0.026, -0.046, 0.546, -0.172, 0.002), // the lug it hangs from, bolted to the side of the frame tube,
    rib(0.0060, 0.132, 0.022, -0.0380, 0.468, -0.172), rib(0.0110, 0.0100, 0.030, -0.0375, 0.420, -0.172), // and the strap down its back with its buckle
  ]), paint, root);
  partMark(root, 'toolbox', -B.x - B.deep, B.y, B.z);
  const screwAt = [1, -1].map((s): Vec3 => [B.x, B.y - 0.006, B.z + s * 0.034]);
  const H = PLOVER_HORN;
  const round5 = Array.from({ length: 5 }, (_, i) => (i / 5) * Math.PI * 2 + 0.3);
  put(merged([
    ...screwAt.map(([x, y, z]) => hexSlot(x, y, z)), hexBolt([-0.050, 0.553, -0.172], [-0.0590, 0.553, -0.172], 0.0080),
    ...round5.map((a) => rib(0.0040, 0.0052, 0.0052, H.x - 0.0085, H.y + Math.cos(a) * (H.r - 0.0050), H.z + Math.sin(a) * (H.r - 0.0050))), // the screws round the horn's rim
  ]), MAT.steel, root).userData.farOff = true;
  put(merged([
    ...screwAt.map(([x, y, z]) => rib(0.0008, 0.0022, 0.0110, x - 0.0044, y, z)),
  ]), MAT.plastic, root).userData.farOff = true;
  // The horn: a painted shell and rim with a dull alloy face screwed into it, its nut in the middle, on a strap from the frame.
  const horn = (profile: readonly (readonly [number, number])[], mat: THREE.Material): THREE.Mesh => put(turned([H.x - 0.030, H.y, H.z], [1, H.y, H.z], profile.map(([r, d]): [number, number] => [r, d]), 14), mat, root);
  horn([[0.0001, 0], [0.0300, 0], [H.r - 0.003, 0.012], [H.r, 0.014], [H.r, 0.020], [H.r - 0.0100, 0.0215]], paint);
  horn([[H.r - 0.0095, 0.0190], [H.r - 0.0100, 0.0240], [H.r - 0.0120, 0.0255], [0.0120, 0.0270], [0.0070, 0.0290], [0.0065, 0.0330], [0.0001, 0.0330]], MAT.engine);
  partMark(root, 'horn', H.x, H.y, H.z);
  put(box(0.0040, 0.072, 0.018, H.x - 0.032, H.y + 0.032, H.z - 0.002, 0.001), paint, root);
}
/** A round screw head standing out of the bike's right side. */
const hexSlot = (x: number, y: number, z: number): THREE.BufferGeometry => turned([x + 0.004, y, z], [-1, y, z], [[0.0075, 0], [0.0078, 0.006], [0.0068, 0.0082], [0.0001, 0.0084]], 12);
/** A chrome ring standing round an axis along z at height `y`. */
export const ringAt = (points: readonly (readonly [number, number])[], y: number, n = 28): THREE.BufferGeometry => lathe(points.map(([r, z]) => [r, z]), n).rotateX(Math.PI / 2).translate(0, y, 0);
