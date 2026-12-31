import * as THREE from 'three';
import { box, merged, put, strip } from './quadPieces.ts';
import { bentTube } from './quadGeometry.ts';
import { along, boltHead, plate, turned } from './barPieces.ts';
import { bothSides, fairNet, forSide, netNormals, netSkin, turnedEdge, type NetSide } from './detail/plastics.ts';
import { type Vec3 } from './detail/moulded.ts';
import { decalMesh, MAKER_FOR } from './detail/decals.ts';
import { boxUv, buildBonnet } from './engineBay.ts';
import { buildBonnetBay } from './yakBay.ts';
import {
  onLine, YAK_BODY, YAK_BONNET, YAK_BONNET_HALF, YAK_BUMPER, YAK_CROWN, YAK_FLARES, YAK_FRONT, YAK_NOSE, YAK_QUARTER, YAK_SILL, YAK_WING,
} from './yakBody.ts';

// The Yak's outside (#2344), drawn through the points yakBody.ts measured: the moulded bonnet with its ribs, the nose round the honeycomb grille, the wings either
// side with the lamps let into them, the black mudguards, the bumper with its two legs, and the sills.

/** The materials it is all drawn in. */
export interface YakMats {
  paint: THREE.MeshStandardMaterial; plastic: THREE.Material; bumper: THREE.Material; frame: THREE.Material; steel: THREE.Material; chrome: THREE.Material; rubber: THREE.Material; cast: THREE.Material;
  dark: THREE.Material; floor: THREE.Material; seat: THREE.Material; lens: THREE.Material; reflector: THREE.Material; indicator: THREE.Material; tail: THREE.Material; reverse: THREE.Material;
  net: THREE.Material; glass: THREE.Material; roof: THREE.Material; rim: THREE.Material; rust: THREE.Material; knob: THREE.Material; red: THREE.MeshStandardMaterial; dash: THREE.Material; print: THREE.MeshStandardMaterial; lit: THREE.MeshBasicMaterial;
}

/** A left-hand piece and its mirror image, as one. */
export const both = (g: THREE.BufferGeometry): THREE.BufferGeometry => bothSides(strip(g));

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** The net turned over if need be, so its skin looks `out`. */
export function facing(net: readonly (readonly Vec3[])[], out: Vec3): Vec3[][] {
  let sum = 0;
  for (const row of netNormals(net)) for (const n of row) sum += n[0] * out[0] + n[1] * out[1] + n[2] * out[2];
  return net.map((row) => (sum < 0 ? row.slice().reverse() : row.slice()));
}

/** A moulded sheet over a net, looking `out`, its free edges turned in by the thickness of the plastic. */
export function moulded(net: readonly (readonly Vec3[])[], out: Vec3, { edges = ['first', 'last', 'start', 'end'], thick = 0.004, back = 0.012, crease = 0.6 }: { edges?: readonly NetSide[]; thick?: number; back?: number; crease?: number } = {}): THREE.BufferGeometry {
  const n = facing(net, out);
  return merged([netSkin(n, { crease }), ...edges.map((e) => turnedEdge(n, e, { thick, back }))]);
}

// Bonnet and nose -------------------------------------------------------------------

/** How far down from the bonnet's middle line each point across it is, and how far out: nearly flat, then rolled over at its edge. */
const ACROSS: readonly (readonly [number, number])[] = [[0, 0], [0.2, 0.001], [0.42, 0.004], [0.62, 0.009], [0.8, 0.017], [0.905, 0.026], [0.965, 0.036], [0.992, 0.050], [1, 0.072]];
const G = YAK_NOSE.grille;
const HOLE = { x: G.w / 2 + 0.018, top: G.y + G.h / 2 + 0.016, foot: G.y - G.h / 2 - 0.016 };

function bonnetRow(z: number): Vec3[] {
  const [y, half] = [onLine(YAK_CROWN, z), onLine(YAK_BONNET_HALF, z)];
  return ACROSS.map(([u, down]): Vec3 => [u * half, y - down, z]);
}
/** The front of the nose across at the height `y`, out to its corner. */
function frontRow(y: number, us: readonly number[]): Vec3[] {
  const z = onLine(YAK_FRONT, y);
  const half = onLine(YAK_BONNET_HALF, z) - 0.012 * Math.max(0, (0.86 - y) / 0.12);
  return us.map((u): Vec3 => [u * half, y, z - YAK_NOSE.turn * u ** 3 - 0.028 * Math.max(0, (u - 0.9) / 0.1) ** 2]);
}

/** A wall straight back to `z` from the outer end of each row, so the seam beside it is a groove and not a hole. */
const wallBack = (rows: readonly Vec3[][], from: 'start' | 'end', z: number): THREE.BufferGeometry =>
  netSkin(facing(rows.map((r) => { const [x, y, near] = r[from === 'end' ? r.length - 1 : 0]; return [[x, y, near], [x, y, z]]; }), [from === 'end' ? 1 : -1, 0, 0]));

/** The height of the bonnet's skin at (x, z), for what stands on it. */
export function onBonnet(x: number, z: number): number {
  const u = Math.abs(x) / onLine(YAK_BONNET_HALF, z);
  return onLine(YAK_CROWN, z) - onLine(ACROSS, u);
}

function bonnetSkin(): THREE.BufferGeometry {
  const zs = [0.745, 0.77, 0.83, 0.903, 0.97, 1.035, 1.10, 1.17, 1.235, 1.295];
  const over = [[1.330, 1.0215, 1, 0.43], [1.352, 1.003, 0.75, 0.63], [1.370, 0.984, 0.5, 0.84]].map(([z, y, k, back]): Vec3[] => { // rolling over the nose, the drop at its edges running out into the front
    const half = onLine(YAK_BONNET_HALF, z);
    return ACROSS.map(([u, down]): Vec3 => [u * half, Math.max(y - down * k * 0.9, G.lip + (y - G.lip) * 0.22), z - back * (YAK_NOSE.turn * u ** 3 + 0.028 * Math.max(0, (u - 0.9) / 0.1) ** 2)]);
  });
  const us = ACROSS.map(([u]) => u);
  const front = [G.lip, 0.945, 0.9].map((y) => frontRow(y, us));
  // Its lower edge steps down beside the grille, as the seam does on the real one.
  const top = [...zs.map(bonnetRow), ...over, front[0]];
  const side = us.findIndex((u) => u * 0.392 >= HOLE.x - 0.001);
  const cheeks = [front[0], front[1], front[2], frontRow(YAK_NOSE.seam, us)].map((r) => {
    const row = r.slice(side);
    const edge: Vec3 = [HOLE.x, row[0][1], row[0][2] + 0.001];
    return [edge, ...row];
  });
  return both(merged([
    moulded(top, [0, 1, 0.3], { edges: ['first'], thick: 0.004, back: 0.02 }),
    moulded(cheeks, [0, 0, 1], { edges: ['last', 'start'], back: 0.02 }), wallBack(cheeks, 'end', 1.27),
    netSkin(facing([bonnetRow(0.745).slice(-1).concat([[0.41, 1.10, 0.745]]), ...[0.97, 1.17, 1.295].map((z): Vec3[] => { const e = bonnetRow(z).slice(-1)[0]; return [e, [e[0] - 0.02, e[1] - 0.012, z]]; })], [1, 0, 0])), // its edge turned under, into the groove
  ]));
}

/** The four pairs of pressed ribs on the bonnet and the three small louvres at each front corner. */
function hoodParts(hood: THREE.Object3D, M: YakMats): void {
  const swell = (x0: number, x1: number, z0: number, z1: number, wide: number, high: number): THREE.BufferGeometry => {
    const n = 7;
    const rows = Array.from({ length: n }, (_, i): Vec3[] => {
      const k = i / (n - 1);
      const z = mix(z0, z1, k);
      const x = mix(x0, x1, k);
      const up = high * Math.min(1, Math.min(k, 1 - k) * 5);
      return [[-1, -0.0015], [-0.62, 0.8], [0, 1], [0.62, 0.8], [1, -0.0015]].map(([a, h]): Vec3 => { const px = x + a * wide * 0.5; return [px, onBonnet(px, z) + (h < 0 ? h : up * h) + 0.0002, z]; });
    });
    return netSkin(facing(rows, [0, 1, 0]), { crease: 0.5 });
  };
  for (const [x, t] of [[-0.29, -0.302], [-0.148, -0.158], [0.148, 0.158], [0.29, 0.302]]) {
    put(merged([swell(x, x, 0.778, 0.90, 0.030, 0.008), swell(x, t, 0.945, 1.185, 0.030, 0.009)]), M.paint, hood, 'hoodRib');
  }
  const vents = [0, 1, 2, 3].map((i) => swell(0.318, 0.318, 1.205 + i * 0.017, 1.214 + i * 0.017, 0.062, 0.0035));
  put(both(merged(vents)), M.paint, hood);
  put(both(box(0.034, 0.024, 0.030, 0.352, 1.001, 1.303)), M.dark, hood); // what each catch is bolted to under the skin
  const bolts = [0.24, 0.36].flatMap((x) => [x, -x]).map((x) => boltHead([x, onBonnet(x, 0.768) - 0.001, 0.768], [x, onBonnet(x, 0.768) + 0.003, 0.768], 0.008));
  put(merged(bolts), M.dark, hood);
}

/** The honeycomb in the grille's frame: long cells in rows, each row half a cell along from the last, cut off square at the frame. */
function honeycomb(w: number, h: number): THREE.BufferGeometry {
  const [cw, ch, t] = [0.050, 0.0285, 0.0055];
  const out: THREE.BufferGeometry[] = [];
  const bar = (a: readonly [number, number], b: readonly [number, number]): void => {
    if (Math.max(a[0], b[0]) < -w / 2 || Math.min(a[0], b[0]) > w / 2 || Math.max(a[1], b[1]) < -h / 2 || Math.min(a[1], b[1]) > h / 2) return;
    const cut = (p: readonly [number, number]): [number, number] => [Math.min(w / 2, Math.max(-w / 2, p[0])), Math.min(h / 2, Math.max(-h / 2, p[1]))];
    const [p, q] = [cut(a), cut(b)];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 0.004) return;
    out.push(new THREE.BoxGeometry(long + t * 0.4, t, 0.012).rotateZ(Math.atan2(q[1] - p[1], q[0] - p[0])).translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0));
  };
  const rows = Math.ceil(h / ch / 2) + 1;
  const cols = Math.ceil(w / cw / 2) + 1;
  for (let r = -rows; r <= rows; r++) {
    for (let c = -cols; c <= cols; c++) {
      const [x, y] = [(c + (r % 2 ? 0.5 : 0)) * cw, r * ch];
      const [s, e] = [cw * 0.33, ch * 0.5]; // the cell's flat top, and the slope down to the next
      bar([x - s, y + e], [x + s, y + e]);
      bar([x + s, y + e], [x + cw * 0.5, y + e * 0.2]);
      bar([x + cw * 0.5, y + e * 0.2], [x + cw * 0.5, y - e * 0.2]);
      bar([x + cw * 0.5, y - e * 0.2], [x + s, y - e]);
    }
  }
  return merged(out);
}

/** The nose under the bonnet's lip: the panel round the grille, the grille in it with the maker's badge, and the radiator's mesh in the dark below. */
function addNose(root: THREE.Object3D, M: YakMats): void {
  const us = [0, 0.2, 0.45, 0.7, HOLE.x / 0.392, 0.88, 0.95, 1];
  const c = us.findIndex((u) => u === HOLE.x / 0.392);
  const below = [HOLE.foot, 0.775, 0.752, YAK_NOSE.foot].map((y) => frontRow(y, us));
  const beside = [YAK_NOSE.seam - 0.004, 0.83, HOLE.foot].map((y) => frontRow(y, us).slice(c));
  const skin = both(merged([
    moulded(below, [0, 0, 1], { edges: ['last'], back: 0.03 }), moulded(beside, [0, 0, 1], { edges: ['first'] }), wallBack([...beside, ...below], 'end', 1.27),
  ]));
  put(skin, M.paint, root);
  // The grille: a raised frame round it, walls back into the dark and the honeycomb set in.
  const grille = new THREE.Group();
  grille.name = 'grille';
  root.add(grille);
  const z = onLine(YAK_FRONT, G.y);
  const loop = (w: number, h: number, dz: number, r = 0.018): Vec3[] => {
    const pts = [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], q) => [0, 1, 2, 3].map((i): Vec3 => {
      const a = ((q + i / 3) * Math.PI) / 2;
      const x = sx * (w / 2 - r) + r * Math.cos(a);
      return [x, G.y + sy * (h / 2 - r) + r * Math.sin(a), z + dz - YAK_NOSE.turn * (Math.abs(x) / 0.392) ** 3];
    }));
    return [...pts, pts[0]];
  };
  put(netSkin(facing([loop(HOLE.x * 2 + 0.006, HOLE.top - HOLE.foot + 0.006, -0.006, 0.002), loop(HOLE.x * 2 - 0.004, HOLE.top - HOLE.foot - 0.002, 0.007), loop(G.w + 0.008, G.h + 0.008, 0.007), loop(G.w - 0.004, G.h - 0.004, 0), loop(G.w - 0.008, G.h - 0.008, -0.034)], [0, 0, 1]), { crease: 0.5 }), M.paint, grille);
  put(honeycomb(G.w - 0.004, G.h - 0.004).translate(0, G.y, z - 0.021), M.paint, grille);
  put(merged([box(G.w - 0.004, G.h - 0.004, 0.004, 0, G.y, z - 0.034), box(0.66, 0.30, 0.008, 0, 0.60, 1.3255), box(0.62, 0.008, 0.06, 0, 0.742, 1.350)]), M.dark, grille); // the dark behind it, and below
  const badge = decalMesh('badge', { maker: MAKER_FOR.yak }, { width: 0.20, name: 'badge' });
  badge.position.set(0, G.y, z - 0.0125);
  badge.userData.wearNookMax = 0.12;
  root.add(badge);
  put(both(box(0.06, 0.020, 0.03, 0.364, 0.925, 1.300)), M.dark, root); // what the bonnet's catches hold on to
  // The radiator's mesh, seen in the gap over the bumper and between its legs.
  const wires: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) wires.push(new THREE.BoxGeometry(0.004, 0.21, 0.004).translate(-0.30 + i * 0.024, 0.625, 1.330));
  for (let i = 0; i < 9; i++) wires.push(new THREE.BoxGeometry(0.62, 0.004, 0.004).translate(0, 0.53 + i * 0.024, 1.332));
  put(merged(wires), M.steel, root);
}

// Wings and lamps -------------------------------------------------------------------

function addWings(root: THREE.Object3D, M: YakMats): void {
  const W = YAK_WING;
  const zs = [0.729, 0.79, 0.85, 0.946, 1.0, 1.053, 1.12, 1.19, 1.25, 1.306];
  const floor = (z: number): number => (z > 1.18 ? mix(0.835, 0.765, Math.min(1, (z - 1.18) / 0.08)) : 0.86);
  const back = (y: number): number => onLine(W.back, y) - 0.729;
  const rows = zs.map((z): Vec3[] => {
    const [y, out, inner] = [onLine(W.crease, z), onLine(W.out, z), onLine(YAK_BONNET_HALF, z) + 0.006];
    const lean = Math.max(0, 1 - (z - 0.729) / 0.2); // the back edge slopes in to its foot
    const side = [y - 0.012, y - 0.05, mix(y, floor(z), 0.55), floor(z)].map((h, i): Vec3 => [out - (i > 1 ? 0.004 : 0), h, z + back(h) * lean]);
    const dip = z < 0.95 ? 0.004 : 0.010;
    return [[inner, y - 0.05, z], [inner + 0.002, y - 0.004 + (z < 1 ? 0.004 : 0), z], [inner + 0.012, y + 0.001, z], [mix(inner, out, 0.55), y + dip * 0.6, z], [out - 0.022, y + 0.001, z], [out - 0.006, y - 0.004, z], ...side];
  });
  const front = [0.994, 0.968, 0.942, 0.90, 0.864, 0.825, 0.79, 0.765].map((y): Vec3[] => {
    const z = onLine(W.face, y);
    const last = rows[rows.length - 1];
    const out = 0.622 - 0.02 * (0.994 - y) - 0.004;
    return [0.392, 0.415, 0.5, out - 0.02, out].map((x, i): Vec3 => [x, y - (i === 4 && y > 0.99 ? 0.008 : 0), i === 4 ? last[6][2] - 0.004 + (z - 1.306) * 0.6 : z - 0.02 * Math.max(0, (x - 0.5) / 0.1) ** 2 * 0.4]);
  });
  const close = [rows[rows.length - 1].slice(1, 6), front[0].map(([x, y, z], i): Vec3 => [i === 0 ? rows[9][1][0] : x, y + 0.0005, z])]; // the rounded top corner over the lamp
  const tail = rows[rows.length - 1].slice(5).map(([x, y]): [number, number] => [y, x]);
  const sideClose = front.map((r): Vec3[] => { const p = r[4]; return [[p[0], p[1], p[2] + 0.0005], [onLine(tail, p[1]) + 0.0003, p[1], 1.3055]]; });
  put(both(merged([
    moulded(rows, [0.4, 1, 0], { edges: ['first', 'end'], back: 0.02, crease: 0.5 }), moulded(front, [0, 0, 1], { edges: ['last'], back: 0.02 }), wallBack(front, 'start', 1.24),
    netSkin(facing(close, [0, 1, 1])), netSkin(facing(sideClose, [1, 0, 0.4])),
  ])), M.paint, root, 'frontBody');
  // The cup holder let in to each wing's top by the dash.
  const cup: Vec3 = [0.552, 1.1505, 0.80];
  put(both(turned(cup, [cup[0], cup[1] + 1, cup[2] + 0.12], [[0.049, -0.006], [0.049, 0.002], [0.046, 0.0045], [0.042, 0.0035], [0.040, 0.0015], [0.030, 0.0012], [0.0005, 0.001]], 22)), M.dark, root);
  // The lamps: a square black panel let in, a round lamp in it in a bright bowl under its glass, and an amber lens down its outer edge.
  const L = YAK_NOSE.lamp;
  const face = (y: number): number => onLine(W.face, y);
  for (const s of [1, -1]) {
    const lean = Math.atan2(face(L.y + 0.05) - face(L.y - 0.05), 0.1);
    const lay = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-lean).translate(0, L.y, face(L.y) + 0.006);
    const P = L.panel;
    const ring = turned([s * L.x, 0, 0.004], [s * L.x, 0, 1], [[L.r + 0.014, 0], [L.r + 0.013, 0.007], [L.r + 0.004, 0.011], [L.r - 0.001, 0.008], [L.r - 0.004, -0.004]], 28);
    put(lay(merged([box(P.w, P.h, 0.024, s * P.x, 0, -0.0045, 0.004), ring, box(0.030, P.h - 0.02, 0.010, s * (P.x + P.w / 2 - 0.021), 0, 0.006, 0.003)])), M.plastic, root, 'lampHousing');
    put(lay(turned([s * L.x, 0, 0], [s * L.x, 0, 1], [[L.r - 0.002, 0.012], [L.r * 0.8, 0.0095], [L.r * 0.45, 0.0085], [0.013, 0.0085], [0.012, 0.013], [0.0005, 0.0135]], 24)), M.reflector, root);
    put(lay(turned([s * L.x, 0, 0], [s * L.x, 0, 1], [[L.r, 0.012], [L.r * 0.9, 0.0165], [L.r * 0.6, 0.020], [L.r * 0.3, 0.0218], [0.0005, 0.0222]], 24)), M.lens, root, 'headlamp');
    put(lay(box(0.020, P.h - 0.034, 0.008, s * (P.x + P.w / 2 - 0.021), 0, 0.0115, 0.003)), M.indicator, root, 'indicator');
  }
}

// Mudguards, bumper and sills ----------------------------------------------------------

/** One mudguard, the left: a flat top falling to a crease, a face down to a rolled lip and a wall in under it, its joint down the middle of its back leg. */
export function flareGeometry(which: 'front' | 'rear'): { skin: THREE.BufferGeometry; bolts: THREE.BufferGeometry } {
  const F = YAK_FLARES[which];
  const rows = F.top.map(([tz, ty], i): Vec3[] => {
    const [lz, ly] = F.lip[i];
    const at = (x: number, k: number, out = 0): Vec3 => [x, mix(ty, ly, k), mix(tz, lz, k) + out];
    const wide = F.out - F.in;
    return [at(F.in, 0.02), at(F.in + wide * 0.30, 0), at(F.in + wide * 0.74, 0.03), at(F.in + wide * 0.90, 0.22), at(F.out - 0.004, 0.42), at(F.out, 0.93), at(F.out - 0.006, 1), at(F.out - 0.024, 1.0), at(F.out - 0.026, 0.86)];
  });
  const fine = fairNet(rows, { along: 2, across: 1 });
  const net = facing(fine, [0.6, 1, 0]);
  const skin = merged([netSkin(net, { crease: 0.42 }), turnedEdge(net, 'first', { thick: 0.004, back: 0.02 }), turnedEdge(net, 'last', { thick: 0.004, back: 0.02 })]);
  const bolts = F.bolts.flatMap((k) => {
    const row = fine[Math.round(k * (fine.length - 1))];
    const [x, y, z] = row[1];
    return [boltHead([x, y - 0.002, z], [x + 0.001, y + 0.006, z], 0.011)];
  });
  return { skin, bolts: merged(bolts) };
}

function addFlares(root: THREE.Object3D, M: YakMats): void {
  const { skin, bolts } = flareGeometry('front');
  for (const s of [1, -1]) put(boxUv(forSide(skin, s)), M.bumper, root, 'flare_front');
  put(both(bolts), M.steel, root);
  // The black liner over each front wheel, in from the mudguard to the frame.
  const lip = YAK_FLARES.front.lip;
  const liner = lip.slice(0, 8).map(([z, y]): Vec3[] => [[0.75, y + 0.012, z], [0.62, y + 0.022, z], [0.50, y + 0.02, z], [0.42, y + 0.004, z]]);
  put(both(netSkin(facing(liner, [0, -1, 0]))), M.dark, root);
}
function addBumper(root: THREE.Object3D, M: YakMats): void {
  const cols = YAK_BUMPER.columns;
  const column = ([x, top, low, z]: readonly [number, number, number, number], i: number): Vec3[] => {
    const back = i > 5 ? 0.075 : 0.115;
    const h = top - low;
    return [
      [x, top - 0.035, z - back], [x, top - 0.003, z - back + 0.004], [x, top, z - back + 0.014], [x, top - 0.004, z - 0.020], [x, top - 0.016, z - 0.006], [x, low + h * 0.42, z],
      [x, low + 0.018, z - 0.014], [x, low, z - 0.030], [x, low + 0.012, z - 0.075],
    ];
  };
  const half = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((r): Vec3[] => cols.map((c, i) => column(c, i)[r]));
  const net = facing(half, [0, 0.3, 1]);
  const body = both(merged([netSkin(net, { crease: 0.45 }), turnedEdge(net, net[0][0][0] > 0.1 ? 'start' : 'end', { thick: 0.004, back: 0.03 })]));
  const bumper = put(boxUv(body), M.bumper, root, 'bumper');
  // The two raked legs and the bar across their feet, which guards the frame's front end.
  const L = YAK_BUMPER.leg;
  const leg = [0, 0.25, 0.6, 0.9, 1].map((k): Vec3[] => {
    const [a, b] = [mix(L.top[0], L.foot[0], k), mix(L.top[1], L.foot[1], k)];
    const [y, z] = [mix(L.y[0], L.y[1], k), mix(L.z[0], L.z[1], k ** 1.5)];
    return [[a, y, z - 0.07], [a, y, z - 0.008], [a + 0.012, y, z], [b - 0.012, y, z], [b, y, z - 0.008], [b + 0.004, y, z - 0.09]];
  });
  const B = YAK_BUMPER.bar;
  put(boxUv(both(moulded(leg, [0, -0.2, 1], { crease: 0.45, edges: ['first', 'last', 'start', 'end'], back: 0.02 }))), M.bumper, root, 'bumperRib');
  const bar = plate([[0.03, -0.012], [0.03, 0.002], [0.012, 0.014], [-0.045, 0.014], [-0.045, -0.012]], -B.half, B.half * 2, 0.002).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0))).translate(0, B.y, B.z);
  put(bar, M.frame, root, 'skidPlate');
  // A small dark pocket at each end of its face.
  put(both(merged([box(0.052, 0.022, 0.006, 0, 0, 0, 0.002).rotateY(0.47).translate(0.435, 0.700, 1.4725)])), M.dark, root, 'bumperPocket');
  bumper.userData.wearNookMax = 0.2;
  for (const s of [1, -1]) { // its arm back to the rail, and the tow loop under it
    put(merged([box(0.045, 0.05, 0.42, s * 0.36, 0.40, 1.20), box(0.05, 0.20, 0.03, s * 0.30, 0.50, 1.385)]), M.frame, root);
    put(bentTube([[s * 0.34, 0.375, 1.255], [s * 0.34, 0.368, 1.345], [s * 0.27, 0.368, 1.345], [s * 0.27, 0.375, 1.255]], 0.008, { bend: 0.03, radial: 7 }), M.steel, root, 'towLoop');
  }
}

function addSills(root: THREE.Object3D, M: YakMats): void {
  put(boxUv(both(along([[0.552, 0.436], [0.690, 0.436], [0.738, 0.90], [0.515, 0.90]], 0.622, 0.634, 0.002))), M.bumper, root); // the lining down from the dash's end to the floor
  const S = YAK_SILL;
  const section: [number, number][] = [[S.x - S.half - 0.02, S.y1 - 0.004], [S.x - S.half, S.y1], [S.x + S.half - 0.02, S.y1], [S.x + S.half - 0.004, S.y1 - 0.010], [S.x + S.half, S.y1 - 0.030], [S.x + S.half - 0.004, S.y0 + 0.02], [S.x + S.half - 0.018, S.y0], [S.x - S.half, S.y0], [S.x - S.half, S.y0 + 0.015]];
  const run = (from: number, to: number): THREE.BufferGeometry => moulded([from, to].map((z) => section.map(([x, y]): Vec3 => [x, y - 0.012 * Math.max(0, z), z])), [1, 0.4, 0], { edges: ['first', 'last'], crease: 0.45 });
  put(boxUv(both(merged([run(S.back, -0.062), run(-0.058, S.front)]))), M.bumper, root, 'sill');
  // The guard up from its back end ahead of the rear tyre, and its bolts.
  const Q = YAK_QUARTER;
  const quarter = [[Q[0], Q[1]], [[-0.53, 0.50], [-0.625, 0.50]], [[-0.585, 0.60], Q[2]], [[-0.612, 0.70], Q[3]]].map(([a, b]): Vec3[] => [[0.655, a[1], a[0]], [0.700, a[1], a[0] - 0.012], [0.705, b[1], b[0] + 0.012], [0.692, b[1], b[0]], [0.53, b[1] + 0.004, b[0] + 0.006]]);
  put(boxUv(both(moulded(quarter, [1, 0, 0], { crease: 0.4, back: 0.014 }))), M.bumper, root);
  put(both(merged([0.415, -0.012, -0.435].map((z) => boltHead([S.x + S.half - 0.003, 0.388 - 0.012 * Math.max(0, z), z], [S.x + S.half + 0.005, 0.388 - 0.012 * Math.max(0, z), z], 0.011)))), M.steel, root);
}

/** All of the front: the tub under the bonnet, the nose, the wings, the lamps, the mudguards, the bumper and the sills, and the bonnet over its bay. */
export function addYakPanels(root: THREE.Object3D, M: YakMats): void {
  // The black tub under the bonnet, which its bay stands on, with walls up to the wings.
  const rows = YAK_BODY.map(({ z, w, y1 }): Vec3[] => [[0, y1, z], [w * 0.25, y1 - 0.003, z], [w * 0.42, y1 - 0.012, z], [w / 2 - 0.005, y1 - 0.02, z], [w / 2 + 0.012, onLine(YAK_WING.crease, z) - 0.045, z]]);
  put(both(netSkin(facing([...rows, [[0, 0.80, 1.315], [0.19, 0.80, 1.315], [0.32, 0.80, 1.315], [0.375, 0.80, 1.315], [0.392, 0.95, 1.315]]], [0, 1, 0]))), M.dark, root, 'bonnetTub');
  buildBonnet(root, 'yak', {
    stations: YAK_BONNET, exponent: 4, paint: M.paint, frame: false, catchX: 0.352, bay: 'bonnetBay', skin: (inner) => put(bonnetSkin(), M.paint, inner), extras: (hood) => hoodParts(hood, M),
  });
  buildBonnetBay(root);
  addNose(root, M);
  addWings(root, M);
  addFlares(root, M);
  addBumper(root, M);
  addSills(root, M);
}
