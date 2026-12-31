import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, rod } from './quadGeometry.ts';
import { box, merged, pair, put } from './quadPieces.ts';
import { plate, rib, turned } from './barPieces.ts';
import { bothSides, fairNet, netSkin, thinPanel, turnedEdge } from './detail/plastics.ts';
import { capRing, roundedLoop, type Vec3 } from './detail/moulded.ts';
import { decalSheet, MAKER_FOR, type SheetPlace } from './detail/decals.ts';
import { trimScale } from './detail/trim.ts';
import type { MatSet } from './detail/parts.ts';
import { rubberSheet, stuck } from './t185Panels.ts';
import {
  MOWER_BOARD, MOWER_BONNET, MOWER_BONNET_BACK, MOWER_FUEL, MOWER_GRILLE, MOWER_HUMP, MOWER_LAMP, MOWER_LOUVRES, MOWER_MUDGUARD, MOWER_NOSE, MOWER_NOSE_TOP, MOWER_SEAT, MOWER_SEAT_HALF,
  MOWER_SWAGE, MOWER_TOP, MOWER_TOWER,
} from './mowerBody.ts';

// The mower's bodywork (#2342), drawn through the points mowerBody.ts measured: a bonnet of folded steel with a black moulded nose, the tower behind it with its
// black top, the footboards with their rubber mats, the flat mudguards and the seat. Heights are off the ground (MOWER_STOOD).

/** Flat on bodywork, a sticker would count as a crevice all over and be buried in dried mud (numberPlates.ts). */
const NOOK = 0.12;

/** Every sticker on it, off the one sheet: the stripe and the model's plate for each side, the badge between the lamps, and the small labels round the driver. */
export interface MowerSheet { material: THREE.Material; stripe: [SheetPlace, SheetPlace]; model: [SheetPlace, SheetPlace]; badge: SheetPlace; warning: SheetPlace; marks: SheetPlace; engine: SheetPlace }
/** The model's plate, with the corners it has cut off at its front, across and down from 0 to 1. */
const PLATE: [number, number][] = [[0.10, 0], [1, 0], [1, 1], [0.04, 1], [0, 0.72]];
export function mowerSheet(): MowerSheet {
  const { material, places: p } = decalSheet([
    { kind: 'strip', opts: { text: 'Ridgeback', shape: 13 } }, { kind: 'strip', opts: { text: 'Ridgeback', shape: 13, lead: true } },
    { kind: 'strip', opts: { text: 'CLIPPER 12', shape: 4.4, points: PLATE } }, { kind: 'strip', opts: { text: 'CLIPPER 12', shape: 4.4, points: PLATE, lead: true } },
    { kind: 'badge', opts: { maker: MAKER_FOR.clipper, model: 'Clipper 12' } }, { kind: 'warning' }, { kind: 'label', opts: { text: 'CHOKE|FAST|SLOW', ink: '#e8e6df', ground: '#14130f' } }, { kind: 'label', opts: { text: '12 HP|FOUR STROKE', ink: '#e8e6df', ground: '#1d3f8f' } },
  ]);
  return { material, stripe: [p[0], p[1]], model: [p[2], p[3]], badge: p[4], warning: p[5], marks: p[6], engine: p[7] };
}
/** Stickers in one mesh on the body. */
export function stickers(root: THREE.Object3D, sheet: MowerSheet, geos: THREE.BufferGeometry[]): void {
  put(mergeGeometries(geos), sheet.material, root).userData.wearNookMax = NOOK;
}

/** A plate standing fore and aft, its outline in [z, y], `deep` thick outwards from `x`. */
export const facing = (outline: readonly (readonly [number, number])[], x: number, deep: number, edge = 0.0008): THREE.BufferGeometry =>
  plate(outline.map(([z, y]): [number, number] => [-z, y]), x, deep, edge).rotateY(Math.PI / 2);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Where a line of [z, y] is at the height `y`, going down it. */
function lineAt(line: readonly (readonly [number, number])[], y: number): number {
  const i = Math.max(1, line.findIndex((p) => p[1] <= y));
  const [a, b] = [line[i - 1], line[i]];
  return mix(a[0], b[0], Math.min(1, Math.max(0, (a[1] - y) / (a[1] - b[1]))));
}

// The bonnet ----------------------------------------------------------------------

/** The bonnet's left half as a net, from its back edge forward and from the crown out and down. */
function bonnetNet(): Vec3[][] {
  const B = MOWER_BONNET;
  return [0, 0.045, 0.078, 0.3, 0.55, 0.8, 1].map((k) => {
    const [half, crown, low] = [B.half, B.crown, B.low].map(([a, b]) => mix(a, b, k));
    const out = MOWER_SWAGE.out * (k < 0.05 ? 0 : 1);
    const S = MOWER_SWAGE.y;
    const section: [number, number][] = [
      [0, crown + 0.003], [half * 0.45, crown + 0.0025], [half - 0.046, crown], [half - 0.022, crown - 0.004], [half - 0.007, crown - 0.013], [half - 0.001, crown - 0.027], [half, crown - 0.044],
      [half, S + 0.010], [half + 0.002, S + 0.004], [half + out - 0.002, S - 0.003], [half + out, S - 0.009], [half + out + 0.001, low + 0.012], [half + out - 0.004, low + 0.002], [half + out - 0.014, low],
    ];
    return section.map(([x, y]): Vec3 => [x, y, mix(lineAt(MOWER_BONNET_BACK, y), mix(B.front[0], B.front[1], (B.crown[1] - y) / (B.crown[1] - B.low[1])), k)]);
  });
}

/** The bonnet with the pressing down each side, its louvres and the hump at its back, the rubber along its back edge, and its stripe. */
export function addMowerBonnet(root: THREE.Object3D, black: THREE.Material, hole: THREE.Material, paint: THREE.Material, sheet: MowerSheet): void {
  const net = bonnetNet();
  const H = MOWER_HUMP;
  const crown = MOWER_BONNET.crown[0] + 0.0015;
  const hump = [[H.z0, -0.004], [H.z0 + 0.012, 0.8], [H.z0 + 0.024, 1], [H.z1 - 0.040, 1], [H.z1 - 0.012, 0.55], [H.z1 + 0.014, -0.004]].map(([z, k]): Vec3[] => [[0, 1], [H.half - 0.016, 1], [H.half - 0.004, 0.7], [H.half + 0.010, -0.12]].map(([x, j]): Vec3 => [x, crown + H.high * Math.min(k, j), z]));
  const side = MOWER_BONNET.half[0] + MOWER_SWAGE.out + 0.0035;
  const L = MOWER_LOUVRES;
  const louvre = Array.from({ length: L.count }, (_, i) => mix(L.top, L.foot, i / (L.count - 1)));
  const bonnet = put(bothSides(merged([
    netSkin(net, { crease: 0.5 }), turnedEdge(net, 'first', { thick: 0.002, back: 0.012 }), turnedEdge(net, 'last', { thick: 0.002, back: 0.012 }), turnedEdge(net, 'end', { thick: 0.002, back: 0.014 }), netSkin(hump, { crease: 0.7 }),
    ...louvre.map((y) => box(0.013, 0.0085, L.z1 - L.z0, side - 0.0015, y, (L.z0 + L.z1) / 2, 0.0045)),
  ])), paint, root);
  put(bothSides(merged(louvre.map((y) => rib(0.006, 0.0072, L.z1 - L.z0 - 0.010, side + 0.0005, y - 0.0076, (L.z0 + L.z1) / 2)))), hole, root).userData.farOff = true;
  // The rubber the bonnet shuts down on, round the front of the tower.
  const seal = MOWER_BONNET_BACK.slice(1).reverse().map(([z, y]): Vec3 => [MOWER_BONNET.half[0] + 0.0005, y, z - 0.004]);
  const over: Vec3[] = [[MOWER_BONNET.half[0] - 0.010, 0.858, 0.146], [MOWER_BONNET.half[0] - 0.040, 0.866, 0.147]];
  const edge = [...seal, ...over];
  put(bentTube([...edge, ...edge.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])], 0.0062, { bend: 0.02, steps: 2, radial: 6 }), black, root);
  bonnet.updateMatrixWorld(true);
  stickers(root, sheet, [1, -1].map((s) => stuck(sheet.stripe[s > 0 ? 0 : 1], 0.560, bonnet, [s * 0.4, 0.7765, 0.442], [-s, 0, 0], [0, 0.058 * s, -s], [6, 2])));
}

// The nose ------------------------------------------------------------------------

/** One ring of the nose, its left half from the middle round to its back edge. */
const ring = (y: number, front: number, half: number, back: number): Vec3[] => [
  [0, y, front], [0.080, y, front - 0.0010], [half - 0.044, y, front - 0.0055], [half - 0.017, y, front - 0.0175], [half - 0.003, y, front - 0.0390], [half, y, front - 0.0600], [half, y, back],
];

/** The black moulded nose with the ribs across its foot, the two lamps set in it and the maker's badge between them. */
export function addMowerNose(root: THREE.Object3D, black: THREE.Material, hole: THREE.Material, chrome: THREE.Material, lensMat: THREE.Material, sheet: MowerSheet): void {
  const G = MOWER_GRILLE;
  const ribs = Array.from({ length: G.ribs }, (_, i) => [[0.02, 0], [0.16, 1], [0.70, 1], [0.86, 0]].map(([k, out]): Vec3[] => {
    const t = (i + k) / G.ribs;
    const [front, half, back] = [G.front, G.half, G.back].map(([a, b]) => mix(a, b, t));
    return ring(mix(G.top, G.foot, t), front + (out ? 0 : -0.012), half + (out ? 0 : -0.006), back);
  })).flat();
  const net = [...MOWER_NOSE_TOP.map((r) => r.slice()), ...MOWER_NOSE.map((r) => ring(r.y, r.front, r.half, r.back)), ...ribs];
  const nose = put(bothSides(merged([netSkin(net, { crease: 0.5 }), turnedEdge(net, 'last', { thick: 0.004, back: 0.020 }), turnedEdge(net, 'end', { thick: 0.003, back: 0.010 })])), black, root);
  // Each lamp is a rounded square down in a black surround, a bright dish behind its glass.
  const L = MOWER_LAMP;
  const loop = (w: number, h: number, r: number, x: number, z: number): Vec3[] => roundedLoop(w, h, r, 3).map(([u, v]): Vec3 => [x + u, L.y + v, z - Math.max(0, x + u - 0.128) * 0.42]);
  const lamp = (x: number): THREE.BufferGeometry => {
    const at = [loop(L.w + 0.016, L.h + 0.016, 0.024, x, L.z - 0.010), loop(L.w + 0.013, L.h + 0.013, 0.023, x, L.z + 0.0035), loop(L.w + 0.002, L.h + 0.002, 0.019, x, L.z + 0.0035), loop(L.w - 0.002, L.h - 0.002, 0.018, x, L.z - 0.004)];
    return netSkin(at.map((r) => [...r, r[0]]), { crease: 0.5, flip: true });
  };
  put(bothSides(lamp(L.x)), black, root);
  for (const s of [1, -1]) {
    // (its light shines from the middle of its box: quadModel.ts addHeadlightBeams)
    const face = [[1, 0], [0.72, 0.0042], [0.34, 0.0066]].map(([k, out]) => loop(L.w * k, L.h * k, 0.018 * k, L.x, L.z - 0.0015 + out));
    const glass = mergeGeometries([netSkin(face.map((r) => [...r, r[0]]), { crease: 1, flip: true }), stripped(capRing(face[2], [0, 0, 1])), ...[-2, -1, 0, 1, 2].map((i) => stripped(rib(0.0045, L.h * 0.84, 0.003, L.x + i * L.w * 0.155, L.y, L.z + 0.0052 - Math.max(0, L.x + i * L.w * 0.155 - 0.128) * 0.42)))]); // ribbed, as the real one's is
    put(s > 0 ? glass : onRight(glass), lensMat, root, 'lens');
  }
  put(box(0.072, 0.052, 0.004, 0, L.y - 0.006, L.z + 0.0005, 0.0012), hole, root);
  put(box(0.074, 0.004, 0.006, 0, L.y - 0.034, L.z + 0.0005, 0.001), chrome, root).userData.farOff = true;
  nose.updateMatrixWorld(true);
  const plateFace = new THREE.Mesh(box(0.072, 0.052, 0.004, 0, L.y - 0.006, L.z + 0.0005, 0.0012));
  stickers(root, sheet, [stuck(sheet.badge, 0.062, plateFace, [0, L.y - 0.006, 1.2], [0, 0, -1], [1, 0, 0], [1, 1])]);
}
const stripped = (g: THREE.BufferGeometry): THREE.BufferGeometry => merged([g]);
/** A left-hand piece turned over for the right. */
function onRight(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const both = bothSides(g);
  const half = both.attributes.position.count / 2;
  const right = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) right.setAttribute(name, new THREE.Float32BufferAttribute(Array.from(both.attributes[name].array).slice(half * 3), 3));
  return right;
}

// The tower and the tunnel ------------------------------------------------------------

/** The tower between the bonnet and the driver, the tunnel behind it under the seat, the black moulding over its top, the tank cap, and the labels round the driver. */
export function addMowerTower(root: THREE.Object3D, black: THREE.Material, paint: THREE.Material, steel: THREE.Material, sheet: MowerSheet): void {
  const T = MOWER_TOWER;
  const back = [...T.back].reverse().map(([z, y]): Vec3[] => [[0, y, z], [0.128, y, z], [0.139, y, z + 0.003], [0.1455, y, z + 0.012]]);
  const lid = [[-0.604, 0.420], [-0.604, 0.546], [-0.600, 0.553], [-0.020, 0.559]].map(([z, y]): Vec3[] => [[0, y, z], [0.137, y, z], [0.1450, y - 0.005, z]]);
  const body = put(merged([
    ...[1, -1].map((s) => facing(T.side, s > 0 ? T.x - 0.0025 : -T.x, 0.0025)), bothSides(merged([netSkin(back, { crease: 0.9 }), netSkin(lid, { crease: 0.9 })])),
    // The box the seat slides on, and the strip its front plate is screwed to.
    box(0.220, 0.088, 0.300, 0, 0.602, -0.330, 0.004), box(0.250, 0.014, 0.320, 0, 0.560, -0.330, 0.003),
  ]), paint, root);
  const L = [...MOWER_TOP].reverse();
  const cap = fairNet(L.map(([z, y]): Vec3[] => [[0, y + 0.002, z], [0.062, y + 0.0015, z], [0.112, y, z], [0.131, y - 0.005, z], [0.1425, y - 0.016, z], z > 0.13 || z < -0.05 ? [0.1450, y - 0.022, z] : [0.1485, y - 0.034, z]]), { along: 1, across: 1 });
  // Its side runs on down between the tower's plate and the bonnet.
  const band: Vec3[][] = [[[0.1436, 0.880, 0.002], [0.1425, 0.903, 0.064], [0.1385, 0.890, 0.128]], ...[[0.014, 0.866, 0.146], [0.050, 0.830, 0.148], [0.075, 0.800, 0.150], [0.086, 0.785, 0.147], [0.158, 0.680, 0.196], [0.226, 0.602, 0.240]].map(([z, y, to]): Vec3[] => [[0.1440, y, z - 0.004], [0.1436, y, (z + to) / 2], [0.1385, y, to]])];
  const top = put(merged([
    bothSides(merged([netSkin(cap, { crease: 0.7 }), turnedEdge(cap, 'first', { thick: 0.003, back: 0.006 }), turnedEdge(cap, 'end', { thick: 0.003, back: 0.006 }), netSkin(band)])),
    // Two ridges moulded along it each side of the column, and the cover on the tunnel with the handle to lift it by.
    ...[1, -1].map((s) => bentTube(MOWER_TOP.slice(1, 6).map(([z, y]): Vec3 => [s * 0.052, y + 0.0005, z]), 0.0045, { bend: 0.02, steps: 1, radial: 5 })),
    box(0.200, 0.012, 0.150, 0, 0.5635, -0.108, 0.004), ...[-0.066, 0.066].map((x) => box(0.012, 0.030, 0.014, x, 0.580, -0.128, 0.003)), rod([-0.070, 0.596, -0.128], [0.070, 0.596, -0.128], 0.0085, 8),
    ...[-0.146, -0.130, -0.082, -0.066].map((z) => rib(0.170, 0.003, 0.005, 0, 0.5705, z)),
  ]), black, root);
  // The cap over the tank, up through the moulding on the right.
  const [cx, cy, cz] = MOWER_FUEL.cap;
  put(merged([
    turned([cx, cy - 0.006, cz], [cx, cy + 1, cz], [[0.0270, 0], [0.0270, 0.012], [0.0300, 0.013], [0.0300, 0.026], [0.0270, 0.0300], [0.0110, 0.0315], [0.0001, 0.0315]], 16),
    ...Array.from({ length: 8 }, (_, i) => rib(0.004, 0.012, 0.006, 0.0296, 0, 0).rotateY((i / 8) * Math.PI * 2).translate(cx, cy + 0.0135, cz)),
  ]), black, root);
  // Along the foot of the tunnel, the fold it is bolted down by, with the bolts, and the two that hold its front plate.
  put(bothSides(merged([[0.410, -0.440], [0.410, -0.180], [0.410, 0.060], [0.640, 0.075], [0.760, 0.020]].flatMap(([y, z]) => [turned([0.1445, y, z], [1, y, z], [[0.0085, 0], [0.0085, 0.005], [0.0060, 0.0075], [0.0001, 0.008]], 7)]))), steel, root).userData.farOff = true;
  for (const m of [body, top]) m.updateMatrixWorld(true);
  const wide = 0.205;
  stickers(root, sheet, [
    ...[1, -1].map((s) => stuck(sheet.model[s > 0 ? 0 : 1], wide, body, [s * 0.4, 0.560, 0.112], [-s, 0, 0], [0, 0, -s], [2, 1])),
    stuck(sheet.warning, 0.052, body, [-0.095, 0.690, -0.4], [0, 0, 1], [-1, 0, 0], [1, 1]),
  ]);
}

// Where the driver's feet go -------------------------------------------------------------

/** A ribbed rubber mat over the four corners of a flat board (inner and outer at its back, then at its front), its ribs running across, its sides following the board's. */
function mat([a, b, c, d]: readonly Vec3[], ribs: number): THREE.BufferGeometry[] {
  const [A, B, C, D] = [a, b, c, d].map((p) => new THREE.Vector3(...p));
  const up = new THREE.Vector3().crossVectors(C.clone().sub(A), B.clone().sub(A)).normalize();
  const point = (along: number, across: number, high: number): Vec3 => {
    const [p, q] = [A.clone().lerp(C, along), B.clone().lerp(D, along)];
    const by = 0.010 / p.distanceTo(q);
    return p.lerp(q, by + across * (1 - by * 2)).addScaledVector(up, high).toArray();
  };
  const block = (from: number, to: number, x0: number, x1: number, low: number, high: number, ease: number): THREE.BufferGeometry => netSkin(
    [[from, low], [from + ease, high], [to - ease, high], [to, low]].map(([k, h]) => [point(k, x0, low), point(k, x0 + 0.01, h), point(k, x1 - 0.01, h), point(k, x1, low)]), { crease: 0.3 });
  return [block(0.03, 0.97, 0, 1, 0, 0.0040, 0.01), ...Array.from({ length: ribs }, (_, i) => block(0.07 + (i / ribs) * 0.88, 0.07 + ((i + 0.6) / ribs) * 0.88, 0.05, 0.95, 0.0035, 0.0095, 0.010))];
}

/** The folded footboards with their mats, and the flat mudguards over the back wheels. */
export function addMowerFootrests(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const B = MOWER_BOARD;
  const M = MOWER_MUDGUARD;
  const under = ([x, y, z]: Vec3, by: number): Vec3 => [x - 0.001, y - by, z];
  const row = ({ inner, outer }: { inner: Vec3; outer: Vec3 }): Vec3[] => [inner, outer, under(outer, 0.024)];
  const board: Vec3[][] = [row(B.up), row(B.heel), row(B.knee), row(B.front)];
  const guard: Vec3[][] = [M.z1, M.z0].map((z): Vec3[] => [[M.x0, M.y, z], [M.x1 - 0.004, M.y, z], [M.x1, M.y - 0.004, z], [M.x1, M.y - M.lip, z]]);
  put(bothSides(merged([
    thinPanel(board, { edges: ['last', 'end'], thick: 0.002, back: 0.010, crease: 0.12 }), thinPanel(guard, { edges: ['end'], thick: 0.002, back: 0.010, crease: 0.9 }),
    // The flap turned down across the front of the board, and across the back of the mudguard.
    netSkin([[under(B.front.inner, 0.024), under(B.front.outer, 0.024)], [B.front.inner, B.front.outer]], { flip: true }), netSkin([[[M.x0, M.y - 0.026, M.z1], [M.x1, M.y - 0.026, M.z1]], [[M.x0, M.y, M.z1], [M.x1, M.y, M.z1]]]),
  ])), paint, root);
  const flat = [B.heel.inner, B.heel.outer, B.knee.inner, B.knee.outer];
  const up = [B.up.inner, B.up.outer, B.heel.inner, B.heel.outer].map(([x, y, z], i): Vec3 => (i % 2 ? [x - 0.008, y, z] : [x, y, z]));
  const flap = [B.knee.inner, B.knee.outer, B.front.inner, B.front.outer];
  put(merged([...[...mat(flat, 13), ...mat(up, 9)].flatMap((g) => [g, mirrored(g)]), ...mat(flap, 8).map(mirrored)]), MAT.rubber, root);
  // The brackets out from the frame that carry them.
  put(merged(pair([[0.128, 0.328, 0.020], [0.280, 0.322, 0.020]], 0.0085, { steps: 1, radial: 6 }).concat(pair([[0.128, 0.328, -0.210], [0.290, 0.324, -0.210]], 0.0085, { steps: 1, radial: 6 }))), MAT.frame, root);
}
/** The mirror image of a piece, for the right. */
const mirrored = (g: THREE.BufferGeometry): THREE.BufferGeometry => onRight(g);

// The seat ----------------------------------------------------------------------------

/** The seat's cushion and back in one shell, higher along each side, with a welt round its edge, a split by the seam with the foam showing, and the slides under it. */
export function addMowerSeat(seat: THREE.Object3D, MAT: MatSet, seatMat: THREE.Material, foam: THREE.Material): void {
  const rows = [...MOWER_SEAT].reverse();
  const n = rows.length;
  const wide = [0.150, 0.166, 0.176, 0.190, 0.200, 0.208, 0.213, 0.215, 0.215, 0.211, 0.203, 0.196];
  const net = fairNet(rows.map(([z, y], i): Vec3[] => {
    const [a, b] = [rows[Math.max(0, i - 1)], rows[Math.min(n - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nz, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; // out of the cushion
    const flat = i < 2 || i > n - 4 ? 0.35 : 1;
    const half = (wide[i] / 0.215) * MOWER_SEAT_HALF;
    const section = [[0, 0], [0.34, 0.001], [0.60, 0.007], [0.80, 0.021], [0.92, 0.019], [0.985, 0.002], [1, -0.020]].map(([k, out]): Vec3 => [half * k, y + ny * out * flat, z + nz * out * flat]);
    return [...section.slice(1).reverse().map(([x, h, d]): Vec3 => [-x, h, d]), ...section];
  }), { along: 2, across: 1 });
  const shell = rubberSheet(net, 0.026);
  const at = shell.attributes.position;
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getZ(i) - at.getY(i)]).flat(), 2));
  const cover = put(trimScale(shell, 'vinyl'), seatMat, seat);
  const last = net[0].length - 1;
  const edge = [...net.map((r) => r[0]), ...net[net.length - 1].slice(2, last - 1), ...net.slice().reverse().map((r) => r[last]), ...net[0].slice(2, last - 1).reverse()];
  put(merged([
    bentTube([...edge, edge[0]], 0.0042, { bend: 0.006, steps: 1, radial: 5 }), // the welt
    // Its pan, and the runners it slides on.
    box(0.250, 0.010, 0.280, 0, 0.6640, -0.320, 0.003), ...[1, -1].flatMap((s) => [box(0.026, 0.018, 0.270, s * 0.088, 0.6535, -0.320, 0.003)]),
  ]), MAT.plastic, seat);
  // Where the vinyl has gone at the front corner, by the welt, and the yellow foam in it.
  cover.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const drop = (x: number, z: number): Vec3 => {
    ray.set(new THREE.Vector3(x, 0.9, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(cover, false)[0];
    if (!hit) throw new TypeError('mowerPanels: the split hangs over the seat’s edge');
    return [hit.point.x, hit.point.y + 0.0012, hit.point.z];
  };
  const split = [[0, 0.006, 0.010], [0.16, 0.026, 0.020], [0.36, 0.034, 0.024], [0.52, 0.024, 0.026], [0.72, 0.030, 0.022], [0.9, 0.012, 0.016], [1, 0.003, 0.004]].map(([k, a, b]) => [-a, -a * 0.6, -a * 0.2, b * 0.3, b * 0.7, b].map((off): Vec3 => drop(0.164 + k * 0.012 + off, -0.138 - k * 0.078)));
  put(netSkin(split, { crease: 1, flip: true }), foam, seat);
  const torn = [...split.map((r) => r[0]), ...split.slice(0, -1).reverse().map((r) => r[r.length - 1])];
  put(bentTube([...torn, torn[0]], 0.0026, { bend: 0.004, steps: 1, radial: 5 }), MAT.plastic, seat); // its torn edge, standing up a little
}
