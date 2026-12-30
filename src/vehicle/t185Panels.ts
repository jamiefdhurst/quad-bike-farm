import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, rod } from './quadGeometry.ts';
import { box, laid, merged, pair, put } from './quadPieces.ts';
import { hexBolt, plate, rib, turned } from './barPieces.ts';
import { bothSides, fairLine, fairNet, netNormals, netSkin, thinPanel, turnedEdge, type Net } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { decalSheet, MAKER_FOR, type SheetPlace } from './detail/decals.ts';
import { trimScale } from './detail/trim.ts';
import {
  T185_BAND, T185_CAP, T185_FLARE, T185_FRONT_FENDER, T185_FRONT_FLAP, T185_LOOP, T185_PANEL, T185_REAR_BODY, T185_RIVETS, T185_SEAT, T185_TAIL, T185_TAIL_MIDDLE, T185_TANK, T185_WHEELS,
} from './t185Body.ts';

// The old three-wheeler's bodywork (#2341), drawn through the points t185Body.ts measured: the tank with its coloured band, the back mudguards in one moulding
// with their black flaps, the seat, the side panels, the chrome loop, and the front mudguard that goes with its wheel. Heights are off the ground.

/** Flat on bodywork, a sticker would count as a crevice all over and be buried in dried mud (numberPlates.ts). */
const NOOK = 0.12;

/** A sheet of rubber over a fine net, `thick` metres through and shut all round, so neither side nor any edge of it is paper. */
export function rubberSheet(net: Net, thick: number): THREE.BufferGeometry {
  const n = netNormals(net);
  const back = net.map((row, i) => row.map(([x, y, z], j): Vec3 => [x - n[i][j][0] * thick, y - n[i][j][1] * thick, z - n[i][j][2] * thick]));
  const last = net[0].length - 1;
  const rim = [...net[0].map((_, j) => [0, j]), ...net.slice(1).map((_, i) => [i + 1, last]), ...net[0].map((_, j) => [net.length - 1, last - j]).slice(1), ...net.map((_, i) => [net.length - 1 - i, 0]).slice(1)];
  return merged([netSkin(net), netSkin(back, { flip: true }), netSkin([rim.map(([i, j]) => net[i][j]), rim.map(([i, j]) => back[i][j])], { crease: 0.5, flip: true })]);
}
/** The left half of a row and its mirror image, as one row right across. */
const across = (half: readonly Vec3[]): Vec3[] => [...half.slice(1).reverse().map(([x, y, z]): Vec3 => [-x, y, z]), ...half];

/** Every sticker on it, off the one sheet: the tank's band for each side, the maker's badge, the black labels' words, and the lozenge and its figures on the back. */
export interface T185Sheet { material: THREE.Material; left: SheetPlace; right: SheetPlace; badge: SheetPlace; label: SheetPlace; lozenge: SheetPlace; size: SheetPlace; name: SheetPlace; drum: SheetPlace }
const BLUE = '#1d3f8f';
/** The lozenge on each back deck, across and down from 0 to 1, its outer end at the left. */
const LOZENGE: [number, number][] = [[0.02, 0.36], [0.20, 0.04], [0.98, 0.04], [0.90, 0.96], [0.12, 0.96]];
export function t185Sheet(): T185Sheet {
  const band = { colours: ['#2f7fd0', '#f2f2ee', BLUE], text: '185 S' };
  const { material, places: [left, right, badge, label, lozenge, size, name, drum] } = decalSheet([
    { kind: 'band', opts: band }, { kind: 'band', opts: { ...band, lead: true } }, { kind: 'badge', opts: { maker: MAKER_FOR.t185, model: 'T185' } }, { kind: 'label', opts: { text: 'ALL TERRAIN CYCLE', ink: '#e8e6df' } },
    { kind: 'panel', opts: { points: LOZENGE, shape: 2, colours: ['#f2f2ee', '#2f7fd0'] } }, { kind: 'lettering', opts: { text: '185 S', ink: BLUE } }, { kind: 'lettering', opts: { text: 'KESTREL', ink: 'rgba(40, 8, 4, 0.42)' } }, { kind: 'lettering', opts: { text: 'KESTREL', ink: '#1a1a1a' } },
  ]);
  return { material, left, right, badge, label, lozenge, size, name, drum };
}
/** One of the sheet's pictures laid on a surface, or a TypeError where it would hang over its edge. */
export function stuck(p: SheetPlace, wide: number, onto: THREE.Object3D, from: Vec3, way: Vec3, across: Vec3, steps: readonly [number, number], proud = 0): THREE.BufferGeometry {
  const g = laid([wide, wide / p.shape], onto, from, way, across, steps, { across: p.u, crop: p.v });
  if (!g) throw new TypeError('t185Panels: a sticker hangs over an edge');
  const [x, y, z] = new THREE.Vector3(...way).normalize().multiplyScalar(-proud).toArray();
  return g.translate(x, y, z).toNonIndexed();
}

// Tank -------------------------------------------------------------------------

/** The tank's left half as a net, from its tail forward and from its ridge down to the seam, drawn fine. */
const tankNet = (): Vec3[][] => fairNet(T185_TANK, { along: 2, across: 2, sharpCols: [4] });

/** A strip along the tank between the band's two edges, laid on its side `s` 1.2 mm off it, with one of the sheet's pictures along it. */
function bandSkin(tank: THREE.Mesh, s: number, { u, v }: SheetPlace): THREE.BufferGeometry {
  const line = (edge: readonly (readonly [number, number])[]) => fairLine(edge.map(([z, y]): Vec3 => [0, y, z]), 4);
  const [top, foot] = [line(T185_BAND.top), line(T185_BAND.foot)];
  const ray = new THREE.Raycaster();
  const deep = 4;
  const rows = top.map((a, i) => Array.from({ length: deep + 1 }, (_, j): Vec3 => {
    const k = j / deep;
    ray.set(new THREE.Vector3(s * 0.4, a[1] + (foot[i][1] - a[1]) * k, a[2] + (foot[i][2] - a[2]) * k), new THREE.Vector3(-s, 0, 0));
    const hit = ray.intersectObject(tank, false)[0];
    if (!hit) throw new TypeError('t185Panels: the band hangs over the tank’s edge');
    return [hit.point.x + s * 0.0012, hit.point.y, hit.point.z];
  }));
  const pos: number[] = [];
  const uv: number[] = [];
  const n = rows.length - 1;
  const corner = (i: number, j: number): void => {
    pos.push(...rows[i][j]);
    const along = s > 0 ? i / n : 1 - i / n; // read from the front back on the left, and from the back forward on the right
    uv.push(u[0] + along * (u[1] - u[0]), v[1] - (j / deep) * (v[1] - v[0]));
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < deep; j++) {
    const quad: readonly (readonly [number, number])[] = [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]];
    for (const [a, b] of s > 0 ? quad : quad.slice().reverse()) corner(a, b);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** The tank with the seam round its foot, its cap, and on each side the coloured band with the maker's badge over it. */
export function addT185Tank(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, sheet: T185Sheet): void {
  const net = tankNet();
  const last = net[0].length - 1;
  // Hollow underneath over the frame's rails, and its nose and its tail rounded in and shut.
  const under = net.map((row): Vec3[] => { const [x, y, z] = row[last]; return [row[last], [x - 0.010, y + 0.001, z], [x * 0.55, y + 0.030, z], [0, y + 0.036, z]]; });
  const shut = (row: readonly Vec3[], dz: number): THREE.BufferGeometry => {
    const y = (row[0][1] + row[last][1]) / 2;
    const ring = [...row, [0, row[last][1] + 0.030, row[last][2]] satisfies Vec3];
    return netSkin([ring, ring.map(([x, h, z]): Vec3 => [x * 0.86, y + (h - y) * 0.86, z + dz]), ring.map(([, , z]): Vec3 => [0, y, z + dz * 1.3])], { crease: 3.2, flip: dz < 0 });
  };
  const seam = net.map((row) => row[last]);
  const tank = put(bothSides(merged([
    netSkin(net, { crease: 0.55 }), netSkin(under), shut(net[net.length - 1], 0.008), shut(net[0], -0.006),
    bentTube(seam, 0.0042, { bend: 0.02, steps: 1, radial: 4 }), // the two halves' flanges, welded together
  ])), paint, root, 'tank');
  tank.updateMatrixWorld(true);
  const { y, z } = T185_CAP;
  put(merged([
    turned([0, -0.012, 0], [0, 1, 0], [[0.0245, 0], [0.0245, 0.013], [0.0275, 0.014], [0.0285, 0.017], [0.0285, 0.027], [0.0262, 0.0320], [0.0150, 0.0345], [0.0001, 0.0350]], 18),
    ...Array.from({ length: 6 }, (_, i) => rib(0.0026, 0.0090, 0.0060, 0.0278, 0.0100, 0).applyMatrix4(new THREE.Matrix4().makeRotationY((i / 6) * Math.PI * 2))),
  ]), MAT.chrome, root, 'tankCap').position.set(0, y, z);
  for (const s of [1, -1]) {
    put(bandSkin(tank, s, s > 0 ? sheet.left : sheet.right), sheet.material, root, 'stripe').userData.wearNookMax = NOOK;
    const { badge } = sheet;
    const wide = 0.118;
    const on = laid([wide, wide / badge.shape], tank, [s * 0.4, 0.7870, 0.128], [-s, 0, 0], [0, -s * 0.12, -s], [10, 4], { across: badge.u, crop: badge.v });
    if (!on) throw new TypeError('t185Panels: the badge hangs over the tank’s edge');
    Object.assign(put(on.translate(s * 0.0008, 0, 0), sheet.material, root, 'badge'), { renderOrder: 1 }).userData.wearNookMax = NOOK;
  }
}

// The back mudguard ---------------------------------------------------------------

/** The left deck as a net, from its back edge forward and from beside the seat out to the lip, drawn fine; and the lower middle between the decks. */
function decks(): { deck: Vec3[][]; middle: Vec3[][] } {
  const rows = T185_REAR_BODY.slice().reverse();
  const deck = fairNet(rows, { along: 2, across: 2, sharpRows: [2] });
  const inner = rows.slice(0, 5).map((row) => row[0]);
  const middle = fairNet(inner.map(([x, y, z], i): Vec3[] => { const [, my] = T185_TAIL_MIDDLE[T185_TAIL_MIDDLE.length - 1 - i]; const low = Math.min(my, y - 0.004); return [[0, low, z], [x - 0.030, low, z], [x - 0.012, low + 0.001, z], [x, y, z]]; }), { along: 2, across: 1, sharpRows: [2], sharpCols: [1, 2] });
  middle.forEach((row, i) => { row[row.length - 1] = deck[i][0]; }); // the very same edge, or a crack shows between them
  return { deck, middle };
}

/** The mudguard over both back wheels, the black flap under each side of it with its screws, the side panels, the chrome loop and the tail lamp. */
export function addT185Rear(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, sheet: T185Sheet): void {
  const { deck, middle } = decks();
  const body = put(bothSides(merged([
    thinPanel(deck, { edges: ['first', 'last', 'end'], thick: 0.0035, back: 0.012, crease: 0.45 }), netSkin(middle, { crease: 0.45 }), turnedEdge(middle, 'first', { thick: 0.0035, back: 0.012 }),
    turnedEdge(deck.slice(8, 14), 'start', { thick: 0.045, back: 0.010 }), turnedEdge(deck.slice(13), 'start', { thick: 0.0035, back: 0.012 }), // the wall it turns down under the seat's edge, and its foot's inner edge
  ])), paint, root, 'rearBody');
  for (const s of [1, -1]) {
    const flap = fairNet(T185_FLARE.map((row) => row.map(([x, y, z]): Vec3 => [x, y, z])).reverse(), { along: 2, across: 2 });
    const g = rubberSheet(flap, 0.0045);
    put(s > 0 ? g : mergeGeometries([bothSides(g)]).clone().copy(mirrored(g)), MAT.rubber, root, 'flare');
  }
  // The lozenge on each sloping deck with its figures, and the maker's name pressed into the lower middle.
  body.updateMatrixWorld(true);
  const down: Vec3 = [0, -0.93, 0.36];
  put(mergeGeometries([
    ...[1, -1].flatMap((s) => [stuck(sheet.lozenge, 0.142, body, [s * 0.232, 0.900, -0.782], down, [-1, 0, 0], [4, 2]), stuck(sheet.size, 0.100, body, [s * 0.230, 0.900, -0.782], down, [-1, 0, 0], [3, 1], 0.0006)]),
    stuck(sheet.name, 0.150, body, [0, 0.900, -0.812], down, [-1, 0, 0], [2, 1]),
  ]), sheet.material, root, 'deckBadges').userData.wearNookMax = NOOK;
  // Its screws, each with a washer: three along the side and two across the back.
  const n = netNormals(deck);
  const near = (p: Vec3): [Vec3, Vec3] => {
    let best: [number, Vec3, Vec3] = [Infinity, p, [0, 1, 0]];
    deck.forEach((row, i) => row.forEach((q, j) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < best[0]) best = [d, q, n[i][j]]; }));
    return [best[1], best[2]];
  };
  put(bothSides(merged(T185_RIVETS.map((p) => {
    const [[x, y, z], [a, b, c]] = near(p);
    return turned([x - a * 0.006, y - b * 0.006, z - c * 0.006], [x + a, y + b, z + c], [[0.0085, 0], [0.0085, 0.0078], [0.0050, 0.0108], [0.0001, 0.0112]], 6);
  }))), MAT.chrome, root).userData.farOff = true;
  // The red panel under each side of the seat, its edges turned in, and the black label on it.
  const [a, b, c, d] = T185_PANEL.corners;
  const out = (net: Net, by: number): Vec3[][] => net.map((row) => row.map(([x, y, z]): Vec3 => [x + by, y, z]));
  const quad = ([p, q, r, t]: readonly Vec3[], bow: number, fine = 2): Vec3[][] => fairNet([0, 0.5, 1].map((k) => { // from its back edge forward, and from the top down
    const [top, foot] = [[q, p], [r, t]].map(([m, o]): Vec3 => [m[0] + (o[0] - m[0]) * k, m[1] + (o[1] - m[1]) * k, m[2] + (o[2] - m[2]) * k]);
    return [0, 0.5, 1].map((j): Vec3 => [top[0] + (foot[0] - top[0]) * j + bow * 4 * j * (1 - j), top[1] + (foot[1] - top[1]) * j, top[2] + (foot[2] - top[2]) * j]);
  }), { along: fine, across: fine });
  put(bothSides(thinPanel(quad([a, b, c, d], 0.004), { thick: 0.003, back: 0.010 })), paint, root);
  const plates = put(bothSides(rubberSheet(out(quad(T185_PANEL.label, 0.0045, 1), 0.0036), 0.005)), MAT.plastic, root);
  plates.updateMatrixWorld(true);
  put(mergeGeometries([1, -1].map((s) => stuck(sheet.label, 0.080, plates, [s * 0.4, 0.560, -0.190], [-s, 0, 0], [s * 0.16, -0.10, -s], [2, 1]))), sheet.material, root, 'panelLabel').userData.wearNookMax = NOOK;
  put(bentTube([...T185_LOOP.slice(0, -1), ...T185_LOOP.slice(0, -1).reverse().map(([x, y, z]): Vec3 => [-x, y, z])], 0.0085, { bend: 0.040, steps: 4, radial: 7 }), MAT.chrome, root);
  // The tail lamp on its bracket under the back edge, where the loop goes round it.
  const [, ly, lz] = T185_TAIL;
  put(merged([box(0.104, 0.040, 0.020, 0, ly, lz + 0.008, 0.004), rib(0.040, 0.004, 0.062, 0, ly + 0.006, lz + 0.040), rod([-0.128, 0.588, -0.744], [0.128, 0.588, -0.744], 0.0085, 8), rib(0.034, 0.024, 0.006, 0, ly - 0.003, lz + 0.052)]), MAT.frame, root);
  put(box(0.094, 0.032, 0.016, 0, ly, lz - 0.007, 0.005), MAT.tail, root, 'tailLight');
}
/** A left-hand piece turned over for the right, its faces still looking out. */
function mirrored(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const both = bothSides(g);
  const half = both.attributes.position.count / 2;
  const right = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) right.setAttribute(name, new THREE.Float32BufferAttribute(Array.from(both.attributes[name].array).slice(half * 3), 3));
  return right;
}

// Seat -------------------------------------------------------------------------

/** The seat: a long black cover sewn across in pleats, piped round its edge, and rolled down to its foot at both ends. */
export function addT185Seat(root: THREE.Object3D, MAT: MatSet, seatMat: THREE.Material): void {
  const rows = T185_SEAT.slice().reverse().map(({ top: [z, y], pipe: [px, py, pz], foot }): Vec3[] => [
    [0, y, z], [px * 0.45, y - 0.001, z], [px * 0.80, y - (y - py) * 0.22, z + (pz - z) * 0.5], [px * 0.965, y - (y - py) * 0.62, pz], [px, py, pz],
    [px + (foot[0] - px) * 0.35 + 0.003, py + (foot[1] - py) * 0.30, pz + (foot[2] - pz) * 0.3], [px + (foot[0] - px) * 0.85 + 0.002, py + (foot[1] - py) * 0.75, pz + (foot[2] - pz) * 0.75], foot,
  ]);
  const net = fairNet(rows, { along: 3, across: 1, sharpCols: [4] });
  // The seams sewn across it, a hand's width apart, less towards the edge.
  const pressed = net.map((row, i) => row.map(([x, y, z], j): Vec3 => [x, y - (i % 3 === 0 && i > 3 && i < net.length - 4 ? [0.0034, 0.0034, 0.0028, 0.0010][j] ?? 0 : 0), z]));
  const last = net[0].length - 1;
  const shut = (row: readonly Vec3[], dz: number): THREE.BufferGeometry => netSkin([
    row, row.map(([x, y, z]): Vec3 => [x * 0.97, y - (y - row[last][1]) * 0.35, z + dz]), row.map(([x, , z]): Vec3 => [x * 0.93, row[last][1] - 0.004, z + dz * 0.9]), row.map(([, , z]): Vec3 => [0, row[last][1] - 0.004, z + dz * 0.5]),
  ], { crease: 0.7, flip: dz < 0 });
  const cover = bothSides(merged([netSkin(pressed, { crease: 0.9 }), turnedEdge(net, 'end', { thick: 0.003, back: 0.012 }), shut(net[0], -0.010), shut(net[net.length - 1], 0.010)]));
  const at = cover.attributes.position;
  const hide = Array.from({ length: at.count }, (_, i) => [at.getX(i) + Math.sign(at.getX(i)) * (0.75 - at.getY(i)), at.getZ(i)]).flat();
  put(trimScale(cover.setAttribute('uv', new THREE.Float32BufferAttribute(hide, 2)), 'vinyl'), seatMat, root, 'seat');
  const edge = net.filter((_, i) => i % 2 === 0).map((row): Vec3 => [row[4][0] + 0.0010, row[4][1], row[4][2]]);
  const [tail] = edge;
  put(merged([bentTube([...edge.slice().reverse(), [tail[0] - 0.030, tail[1], tail[2] - 0.011], [0, tail[1], tail[2] - 0.012], [-tail[0] + 0.030, tail[1], tail[2] - 0.011], ...edge.map(([x, y, z]): Vec3 => [-x, y, z])], 0.0042, { bend: 0.02, steps: 1, radial: 4 })]), MAT.plastic, root);
}

// The front mudguard ----------------------------------------------------------------

/** The front mudguard with its flap, about the front axle: it is bolted between the legs and goes up and down with the wheel. */
export function addT185FrontFender(wheel: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const here = <G extends THREE.BufferGeometry>(g: G): G => g.translate(0, -T185_WHEELS.radius, -T185_WHEELS.frontZ);
  const net = fairNet(T185_FRONT_FENDER.map(({ crown: [cz, cy], lip: [lz, ly], half }): Vec3[] => {
    const at = (x: number, k: number): Vec3 => [half * x, cy + (ly - cy) * k, cz + (lz - cz) * k];
    return [at(0, 0), at(0.52, 0.02), at(0.84, 0.09), at(0.965, 0.22), at(1, 0.44), at(1, 1)];
  }), { along: 2, across: 1 });
  put(here(bothSides(thinPanel(net, { edges: ['first', 'last', 'end'], thick: 0.0035, back: 0.009 }))), paint, wheel, 'frontFender');
  const flap = fairNet(T185_FRONT_FLAP.map(({ z, y, half }): Vec3[] => across([[0, y, z], [half * 0.55, y + 0.001, z - 0.001], [half, y + 0.004, z + (y > 0.41 ? 0.004 : -0.010)]])), { along: 2, across: 1 });
  put(here(rubberSheet(flap, 0.005)), MAT.rubber, wheel, 'frontFlap');
  put(here(merged([1, -1].flatMap((s) => [turned([s * 0.094, 0.451, 0.294], [s * 0.094, 0.451, 0.260], [[0.0090, 0], [0.0090, 0.0110], [0.0062, 0.0120], [0.0055, 0.0145], [0.0001, 0.0155]], 8), hexBolt([s * 0.158, 0.611, 0.496], [s * 0.1690, 0.611, 0.496], 0.0085)]))), MAT.chrome, wheel);
  // The bosses on the legs it is bolted to.
  put(here(merged([1, -1].map((s) => rod([s * 0.108, 0.611, 0.496], [s * 0.134, 0.611, 0.496], 0.0110, 8)))), paint, wheel);
}
