import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { boltHead, plate, rib, turned } from './barPieces.ts';
import { bothSides, fairNet, netNormals, netSkin, otherSide, turnedEdge } from './detail/plastics.ts';
import { capRing, type Vec3 } from './detail/moulded.ts';
import { decalSheet, MAKER_FOR, type SheetPlace } from './detail/decals.ts';
import { stuck } from './t185Panels.ts';
import {
  cowlShoulder, HARTLEY_BONNET, HARTLEY_COWL, HARTLEY_FOOT, HARTLEY_GRILLE, HARTLEY_LAMP, HARTLEY_LID, HARTLEY_NOSE, HARTLEY_PLAN, HARTLEY_SHOULDER, HARTLEY_STOOD, HARTLEY_TOOLBOX, lineAt, MF_GUARD, MF_WHEELS,
} from './hartleyBody.ts';

// The tractor's tinwork (#2343), drawn through the points hartleyBody.ts measured: the bonnet with its lid and the crease along its sides, the nose with the
// pressed grille, the headlamps on their stalks, the cowl round the tank, the clam-shell mudguards, the footplates and the toolbox. Heights are off the ground.

/** The materials it is all drawn in. */
export interface HartleyMats {
  paint: THREE.Material; grey: THREE.Material; bolt: THREE.Material; dark: THREE.Material; black: THREE.Material; rubber: THREE.Material; steel: THREE.Material; chrome: THREE.Material; rust: THREE.Material; hole: THREE.Material;
  brass: THREE.Material; red: THREE.Material; galvanised: THREE.Material; lens: THREE.Material; tail: THREE.Material; seat: THREE.Material;
}
/** Flat on bodywork, a sticker would count as a crevice all over and be buried in dried mud (numberPlates.ts). */
const NOOK = 0.12;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const SHEET = { thick: 0.0024, back: 0.012 };

/** Its stickers off the one sheet: the maker's name for each side and the nose, and the plate on the cowl. */
export interface HartleySheet { material: THREE.Material; badge: SheetPlace; data: SheetPlace }
export function hartleySheet(): HartleySheet {
  const { material, places: p } = decalSheet([
    { kind: 'badge', opts: { maker: MAKER_FOR.hartley } },
    { kind: 'label', opts: { text: 'HARTLEY TRACTORS|TYPE 35 D|No. 35 1960|12 VOLT + EARTH', ink: '#3a3428', ground: '#a9a496' } },
  ]);
  return { material, badge: p[0], data: p[1] };
}

// The bonnet ----------------------------------------------------------------------

/** The bonnet's left side across at `z`, from its crown out and down to its lower edge. */
function bonnetRow(z: number): Vec3[] {
  const B = HARTLEY_BONNET;
  const [crown, half, crease, out, low] = [B.crown, B.half, B.crease, B.out, B.low].map((l) => lineAt(l, z));
  const drop = crown - Math.max(crease, low + 0.0015);
  return [
    ...HARTLEY_SHOULDER.map(([u, v]): Vec3 => [u * half, crown - v * drop, z]),
    [half + out * 0.7, crown - drop - Math.min(0.007, (crease - low) * 0.3), z], [half + out, crown - drop - Math.min(0.014, (crease - low) * 0.6), z], [half + out, low, z],
  ];
}

/** The nose's left side across at the height `y`, from the middle of its front round to its back edge. */
function noseRow(y: number): Vec3[] {
  const N = HARTLEY_NOSE;
  const edge = HARTLEY_BONNET.to;
  const [front, back] = [lineAt(N.front, y), lineAt(N.back, y)];
  const over = y > N.seam;
  const half = over ? halfOver(y) : lineAt(N.half, y);
  const round = HARTLEY_PLAN.map(([u, v]): [number, number] => [u * half, edge + (front - edge) * v]);
  if (over) return round.map(([x, z]): Vec3 => [x, y, z]);
  // The first six points are its front; the last four go on along the side to where it stops at the arch.
  const at = (z: number): number => (z >= edge ? lineAt(HARTLEY_PLAN.map(([u, v]): [number, number] => [1 - v, u]), 1 - (z - edge) / (front - edge)) * half : mix(half, half + 0.006, (edge - z) / 0.08));
  const from = round[5][1];
  return [...round.slice(0, 6), ...[0.34, 0.67, 1].map((k): [number, number] => { const z = mix(from, back, k); return [at(z), z]; })].map(([x, z]): Vec3 => [x, y, z]);
}
/** Half the bonnet's width at its front edge at the height `y`. */
function halfOver(y: number): number {
  const row = bonnetRow(HARTLEY_BONNET.to).slice(0, HARTLEY_SHOULDER.length);
  return lineAt(row.map(([x, up]): [number, number] => [-up, x]), -y);
}

/** Where the front of the nose is at (x, y), or its slope across there. */
function onNose(x: number, y: number): number {
  const row = noseRow(y);
  return lineAt(row.map((p): [number, number] => [p[0], p[2]]), Math.abs(x));
}

/** The bonnet, the lid down its middle with its catches, the seams at its front and the rubber it shuts down on, and the maker's name along each side. */
export function addHartleyBonnet(root: THREE.Object3D, M: HartleyMats, sheet: HartleySheet): void {
  const B = HARTLEY_BONNET;
  const net = [B.from, 0.20, 0.255, 0.285, 0.318, 0.42, 0.56, 0.68, 0.745, 0.788, 0.824, 0.862, B.to].map(bonnetRow);
  // Over the seam the front rounds down to the nose in one piece with it.
  const N = HARTLEY_NOSE;
  const crown = lineAt(B.crown, B.to);
  const rim = bonnetRow(B.to).slice(1, HARTLEY_SHOULDER.length).map(([, y]) => y).filter((y) => y > N.seam + 0.006); // the bonnet's own heights, so the two meet point for point with no crack between
  const front = [crown - 0.0004, ...rim, N.seam + 0.0028].map(noseRow);
  const bonnet = put(bothSides(merged([
    netSkin(net, { crease: 0.42 }), turnedEdge(net, 'first', SHEET), turnedEdge(net, 'end', SHEET),
    netSkin(front, { crease: 0.6 }), turnedEdge(front, 'last', SHEET),
  ])), M.paint, root, 'bonnet');
  bonnet.updateMatrixWorld(true);
  // The lid: a shallow tray of its own standing on the crown, its front end following the nose down.
  const L = HARTLEY_LID;
  const lidAt = (z: number): number => (z <= B.to ? lineAt(B.crown, z) : lineAt([[N.front[12][1], crown], [N.front[11][1], N.front[11][0]], [N.front[10][1], N.front[10][0]]], z));
  const lid = [[L.from, 0], [L.from + 0.001, 0.75], [L.from + 0.008, 1], [0.35, 1], [0.60, 1], [0.80, 1], [B.to, 1], [0.965, 1], [L.to - 0.012, 1], [L.to - 0.002, 0.75], [L.to, 0]].map(([z, k]): Vec3[] => {
    const [half, y] = [mix(L.half[0], L.half[1], (z - L.from) / (L.to - L.from)), lidAt(z)];
    return [[0, 1], [half - 0.010, 1], [half - 0.003, 0.72], [half, -0.35]].map(([x, up]): Vec3 => [x, y - 0.0006 + L.high * Math.min(k, up), z]);
  });
  put(bothSides(netSkin(lid, { crease: 0.55 })), M.paint, root, 'bonnetLid');
  put(merged([
    box(0.118, 0.012, 0.010, 0, lidAt(L.from) + 0.0035, L.from - 0.003, 0.003), // the rubber across its back end
    bentTube([...bonnetRow(B.from).reverse(), ...bonnetRow(B.from).slice(1).map(([x, y, z]): Vec3 => [-x, y, z])].map(([x, y, z]): Vec3 => [x, y + 0.0005, z]), 0.0078, { bend: 0.03, steps: 2, radial: 6 }),
  ]), M.rubber, root);
  // Its two catches: a chrome turn-button on a plate, one behind and one at the front.
  put(merged(L.catches.flatMap((z) => { const y = lidAt(z) + L.high - 0.001; return [turned([0, y, z], [0, 1, 0], [[0.0165, 0], [0.0165, 0.0025], [0.0075, 0.0040], [0.0070, 0.0085], [0.0001, 0.0095]], 12), box(0.006, 0.009, 0.026, 0, y + 0.0105, z, 0.0015)]; })), M.chrome, root);
  // The number after its name, in bright figures on the paint, as the real one's is.
  const ray = new THREE.Raycaster();
  const figure = (path: readonly [number, number][], s: number, z: number): THREE.BufferGeometry => bentTube(path.map(([along, up]): Vec3 => {
    const at = z - s * (along + up * 0.14);
    ray.set(new THREE.Vector3(s * 0.5, 1.055 + up, at), new THREE.Vector3(-s, 0, 0));
    const [hit] = ray.intersectObject(bonnet);
    return [hit ? hit.point.x + s * 0.0012 : s * 0.24, 1.055 + up, at];
  }), 0.0045, { bend: 0.004, steps: 1, radial: 5 });
  const three: [number, number][] = [[0, 0.034], [0.018, 0.034], [0.008, 0.020], [0.019, 0.013], [0.015, 0.001], [0, 0.002]];
  const five: [number, number][] = [[0.046, 0.034], [0.029, 0.034], [0.028, 0.019], [0.043, 0.020], [0.045, 0.004], [0.027, 0.001]];
  put(merged([1, -1].flatMap((s) => [three, five].map((f) => figure(f.map(([a, u]): [number, number] => [a * 1.3, u * 1.3 - 0.005]), s, s > 0 ? 0.658 : 0.757)))), M.chrome, root);
  put(mergeGeometries([1, -1].map((s) => stuck(sheet.badge, 0.250, bonnet, [s * 0.5, 1.072, s > 0 ? 0.795 : 0.620], [-s, 0, 0], [0, 0, -s], [8, 5], 0.0014))), sheet.material, root, 'bonnetName').userData.wearNookMax = NOOK;
}

// The nose ------------------------------------------------------------------------

/** The nose under the seam with the grille let into its front, its two screws, the hole for the starting handle and the maker's badge over it. */
export function addHartleyNose(root: THREE.Object3D, M: HartleyMats, sheet: HartleySheet): void {
  const N = HARTLEY_NOSE;
  const heights = [N.seam - 0.0012, 0.991, 0.982, 0.965, 0.9475, 0.915, 0.874, 0.815, 0.745, 0.67, 0.60, N.foot + 0.014, N.foot + 0.003, N.foot];
  const tuck = (z: number): number => Math.min(1, Math.max(0, (z - 1.03) / 0.06)); // its foot turns under at the front, not at its back corners
  const net = heights.map((y, i): Vec3[] => noseRow(y).map(([x, up, z]): Vec3 => (i < 12 ? [x, up, z] : [x * (1 - (i === 12 ? 0.015 : 0.05) * tuck(z)), up, z - (i === 12 ? 0.003 : 0.012) * tuck(z)])));
  const nose = put(bothSides(merged([netSkin(net, { crease: 0.6 }), turnedEdge(net, 'first', SHEET), turnedEdge(net, 'end', { thick: 0.0024, back: 0.016 }), turnedEdge(net, 'last', { thick: 0.0024, back: 0.010 })])), M.paint, root, 'nose');
  nose.updateMatrixWorld(true);
  const G = HARTLEY_GRILLE;
  /** The grille's foot is bowed down in its middle. */
  const footAt = (u: number): number => G.foot - G.drop * (1 - u * u);
  const on = (u: number, v: number, proud: number): Vec3 => {
    const y = mix(G.top, footAt(u), v);
    const half = mix(G.halfTop, G.halfFoot, v);
    const corner = Math.min(1, Math.min(v, 1 - v) / 0.07); // its corners are rounded off
    const x = u * (half - (1 - Math.sqrt(1 - (1 - corner) ** 2)) * 0.022);
    return [x, y, onNose(x, y) + proud];
  };
  /** A piece of it across `us` and down `vs`, or down where `vs` says for each point across. */
  const patch = (us: readonly number[], vs: readonly (number | readonly number[])[], proud: (i: number, j: number) => number): THREE.BufferGeometry => netSkin(vs.map((v, i) => us.map((u, j) => on(u, typeof v === 'number' ? v : v[j], proud(i, j)))), { crease: 0.4 });
  const [inner, outer] = [G.strip / G.halfTop, 1 - G.frame / G.halfTop];
  const vs = [0, 0.02, 0.05, 0.10, 0.22, 0.36, 0.5, 0.64, 0.78, 0.90, 0.95, 0.98, 1];
  // Behind the slots, dark; over it the plate: its rim and its plain middle, and a louvre between each two slots, standing out along its lower edge.
  put(bothSides(patch([0, 0.12, 0.25, 0.36, 0.48, 0.60, 0.72, 0.84, 0.985], vs, (i) => (i === 0 || i === vs.length - 1 ? -0.0040 : 0.0020))), M.hole, root, 'grilleDark');
  const [top, foot] = [0.045, 0.955];
  const slats = Array.from({ length: G.slots + 1 }, (_, i) => {
    const pitch = (foot - top) / G.slots;
    const v = top + i * pitch;
    if (i === 0 || i === G.slots) return patch([inner - 0.03, inner + 0.07, 0.36, 0.55, 0.72, outer - 0.09, outer + 0.03], i ? [v, v + pitch * 0.3] : [v - pitch * 0.3, v], () => 0.0055);
    // Each louvre is rolled out along its middle and spreads at its ends, so the slot between two is a leaf's shape.
    const down = [[-0.52, -0.05, 0.52], [-0.36, -0.03, 0.26], [-0.29, -0.02, 0.17], [-0.27, -0.02, 0.15], [-0.29, -0.02, 0.17], [-0.36, -0.03, 0.26], [-0.52, -0.05, 0.52]].map((o) => o.map((k) => v + pitch * k));
    return patch([inner - 0.03, inner + 0.07, 0.36, 0.55, 0.72, outer - 0.09, outer + 0.03], [0, 1, 2].map((k) => down.map((d) => d[k])), (k, j) => (j === 0 || j === 6 ? 0.0056 : [0.0036, 0.0105, 0.0042][k]));
  });
  const rim = patch([outer, outer + 0.025, 0.985, 1, 1.004], vs, (_, j) => [0.0035, 0.0068, 0.0068, 0.0045, -0.002][j]);
  const strip = patch([0, inner * 0.72, inner * 0.94, inner], vs, (_, j) => [0.0082, 0.0082, 0.0066, 0.003][j]);
  const across = [[0, 0.004, top - 0.012, top], [foot, foot + 0.012, 0.996, 1]].map((v, e) => patch([0, 0.15, 0.3, 0.45, 0.6, 0.72, 0.85, 0.985], v, (i) => (e ? [0.0062, 0.0068, 0.0068, -0.002] : [-0.002, 0.0068, 0.0068, 0.0062])[i]));
  put(bothSides(merged([...slats, rim, strip, ...across])), M.grey, root, 'grille');
  const screw = on(0.82, 0.024, 0.0066);
  put(bothSides(merged([turned(screw, [screw[0], screw[1], screw[2] + 1], [[0.0068, 0], [0.0060, 0.0028], [0.0001, 0.0034]], 8)])), M.steel, root);
  put(merged([turned([0, 0.574, onNose(0, 0.574) - 0.002], [0, 0.574 - 0.22, onNose(0, 0.574) + 0.998], [[0.0170, 0], [0.0170, 0.0036], [0.0001, 0.0036]], 14)]), M.hole, root); // where the starting handle goes in
  // The seam down each corner, where the front panel is let into the sides, going on up and in over the bonnet to its lid.
  const corner = [[0.893, N.foot + 0.004], [0.893, 0.64], [0.893, 0.80], [0.893, 0.93], [0.893, 1.000], [0.888, 1.055], [0.865, 1.095], [0.780, 1.124], [0.640, 1.142], [0.520, 1.151]];
  const ray = new THREE.Raycaster();
  const skins = [nose, front(root)];
  /** On the tin at the height `y` and `u` of the way across, laid there from ahead so it follows every fold. */
  const laid = (u: number, y: number): Vec3 => {
    const x = u * (y > N.seam ? halfOver(y) : lineAt(N.half, y));
    ray.set(new THREE.Vector3(x, y, 2), new THREE.Vector3(0, 0, -1));
    const [hit] = ray.intersectObjects(skins);
    const n = hit?.face?.normal ?? new THREE.Vector3(0, 0, 1);
    const k = Math.sign(n.z) * 0.0013;
    return [x + n.x * k, y + n.y * k, (hit ? hit.point.z : onNose(x, y)) + n.z * k];
  };
  const down = corner.slice(1).flatMap(([u, y], i) => { const [v, from] = corner[i]; const n = Math.max(1, Math.round(Math.hypot((u - v) * 0.22, y - from) / 0.022)); return Array.from({ length: n }, (_, k): [number, number] => [mix(v, u, k / n), mix(from, y, k / n)]); }).concat([[0.520, 1.151]]);
  put(bothSides(netSkin(down.map(([u, y]): Vec3[] => [-0.0105, 0.0105].map((d) => laid(u + d, y))))), M.hole, root);
  // Behind the seam between it and the bonnet, back from the grille and down to the arch: the lip the two are screwed to, so no daylight comes through.
  const edge: Vec3[] = [...noseRow(N.seam).slice(2), [0.2400, 0.9835, 0.862], [0.2440, 0.9500, 0.826], [0.2445, 0.9505, 0.8165]];
  put(bothSides(netSkin(edge.map(([x, y, z], i): Vec3[] => [i === edge.length - 1 ? -0.002 : -0.011, 0.011].map((up): Vec3 => [x * 0.968, y + up, i < 4 ? z - 0.010 : z])))), M.hole, root);
  const badge = stuck(sheet.badge, 0.120, front(root), [0, 1.0935, 2], [0, 0, -1], [1, 0, 0], [8, 5], 0.0016);
  put(badge, sheet.material, root, 'badgeMount').userData.wearNookMax = NOOK;
}
/** The bonnet's front, which the badge is laid on. */
function front(root: THREE.Object3D): THREE.Object3D {
  const b = root.getObjectByName('bonnet');
  if (!b) throw new TypeError('hartleyPanels: no bonnet to put the badge on');
  return b;
}

/** The headlamps: a red cup with a chrome rim and a ribbed glass, on a stalk from a plate bolted to the nose's side. */
export function addHartleyLamps(root: THREE.Object3D, M: HartleyMats): void {
  const L = HARTLEY_LAMP;
  for (const s of [1, -1]) {
    const at = (p: Vec3): Vec3 => [p[0] * s, p[1], p[2]];
    const back = L.z - L.deep;
    put(turned(at([L.x, L.y, back]), at([L.x, L.y, back + 1]), [[0.0001, 0], [0.026, 0.0015], [0.046, 0.0130], [0.0600, 0.0340], [0.0675, 0.0600], [0.0690, 0.0700], [0.0620, 0.0700]], 22), M.paint, root, 'lampCup');
    const P = L.plate;
    put(merged([
      turned(at([P[0] - 0.004, P[1], P[2]]), at([P[0] + 1, P[1], P[2]]), [[0.0001, 0], [0.036, 0], [0.036, 0.0080], [0.028, 0.0125], [0.016, 0.0160], [0.0001, 0.0165]], 16),
      bentTube([at([P[0], P[1], P[2]]), at([P[0] + 0.050, P[1] - 0.012, P[2] + 0.004]), at([L.x, L.y - 0.060, back + 0.036]), at([L.x, L.y - 0.030, back + 0.036])], 0.0115, { bend: 0.03, steps: 3, radial: 8 }),
      turned(at([L.x, L.y - 0.076, back + 0.036]), at([L.x, 9, back + 0.036]), [[0.0001, 0], [0.0165, 0.001], [0.0185, 0.012], [0.0165, 0.022]], 10),
    ]), M.paint, root, 'lampBracket');
    put(merged([0, 1, 2].map((i) => { const a = i * 2.1 + 0.5; return boltHead(at([P[0] + 0.002, P[1] + Math.sin(a) * 0.026, P[2] + Math.cos(a) * 0.026]), at([P[0] + 0.0125, P[1] + Math.sin(a) * 0.026, P[2] + Math.cos(a) * 0.026]), 0.0062); })), M.steel, root);
    const face = back + 0.0690;
    put(new THREE.TorusGeometry(L.r, 0.0042, 5, 22).translate(s * L.x, L.y, face + 0.0015), M.chrome, root);
    const dome = (k: number): number => face + 0.0010 + 0.0125 * (1 - k * k);
    const glass = [turned(at([L.x, L.y, 0]), at([L.x, L.y, 1]), [1, 0.8, 0.55, 0.28].map((k): [number, number] => [L.r * k, dome(k)]).concat([[0.0001, dome(0)]]), 22)];
    // Its flutes, each a fine rib down the glass that follows its dome.
    for (let i = -4; i <= 4; i++) {
      const [u, tall] = [i * 0.19, Math.sqrt(1 - (i * 0.19) ** 2) * 0.93];
      glass.push(bentTube([-1, -0.35, 0.35, 1].map((k): Vec3 => [s * L.x + u * L.r, L.y + k * tall * L.r, dome(Math.hypot(u, k * tall)) + 0.0002]), 0.0017, { bend: 0.001, steps: 1, radial: 3 }));
    }
    put(merged(glass), M.lens, root, 'headlight');
  }
}

// The cowl ------------------------------------------------------------------------

/** The cowl round the fuel tank, its top sloping down to the driver and its back leaning in, the filler's cap and its plate. */
export function addHartleyCowl(root: THREE.Object3D, M: HartleyMats, sheet: HartleySheet): void {
  const C = HARTLEY_COWL;
  const net = C.z.map((z, i): Vec3[] => cowlShoulder(z).map(([u, v]): Vec3 => {
    const y = mix(C.top[i], C.foot[i], v);
    return [u * C.half[i], y, z + Math.max(0, C.top[i] - y) * C.lean * Math.max(0, Math.min(1, (0.078 - z) / 0.10))];
  })).reverse();
  const back = net[0];
  const cap = capRing([...back, ...back.slice(1).reverse().map(([x, y, z]): Vec3 => [-x, y, z])], [0, 0, -1]);
  const cowl = put(mergeGeometries([bothSides(merged([netSkin(net, { crease: 0.5 }), turnedEdge(net, 'last', SHEET), turnedEdge(net, 'end', { thick: 0.0024, back: 0.014 })])), merged([cap])]), M.paint, root, 'cowl');
  cowl.updateMatrixWorld(true);
  put(mergeGeometries([stuck(sheet.data, 0.056, cowl, [0.088, 1.022, -1], [0, 0, 1], [-1, 0, 0], [1, 1], 0.0012)]), sheet.material, root, 'dataPlate').userData.wearNookMax = NOOK;
  put(merged([[0.0640, 1.0085], [0.1120, 1.0085], [0.0640, 1.0355], [0.1120, 1.0355]].map(([x, y]) => turned([x, y, backOf(y) + 0.0006], [x, y, -9], [[0.0030, 0], [0.0022, 0.0022], [0.0001, 0.0026]], 6))), M.steel, root);
  // The filler's cap, behind the big dial under the lid's end on the real one; here in the open on the cowl's shoulder, where it can be got at.
  const [x, z] = [0.176, 0.078];
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0));
  const [seat] = ray.intersectObject(cowl);
  if (!seat?.face) throw new TypeError('hartleyPanels: no cowl under the tank cap');
  const [{ x: px, y: py, z: pz }, up] = [seat.point, seat.face.normal.clone().setY(Math.abs(seat.face.normal.y))];
  put(turned([px - up.x * 0.004, py - up.y * 0.004, pz - up.z * 0.004], [px + up.x, py + up.y, pz + up.z], [[0.0290, 0], [0.0290, 0.0100], [0.0325, 0.0110], [0.0325, 0.0230], [0.0290, 0.0270], [0.0001, 0.0285]], 16), M.dark, root, 'tankCap');
}
/** Where the cowl's back is at the height `y`. */
export function backOf(y: number): number {
  const C = HARTLEY_COWL;
  return C.z[6] + (C.top[6] - y) * C.lean;
}

// Mudguards, footplates and toolbox ----------------------------------------------------

/** One mudguard's skin (the left's), in the ground's frame: an arch over the tyre whose inner side turns down and draws in to the axle. */
function guardNet(): Vec3[][] {
  const G = MF_GUARD;
  const n = 17;
  return Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1);
    const deep = 0.100 + (G.deep - 0.100) * Math.sin(Math.PI * k) ** 0.9;
    // Its section, from the rolled outer edge over its crown and down its inner side.
    const section: [number, number][] = [
      [G.out - 0.004, 0.020], [G.out, 0.010], [G.out - 0.010, 0], [0.735, -0.006], [0.650, -0.007], [0.570, -0.002], [0.510, 0.008], [0.468, 0.026], [G.in + 0.006, 0.054], [G.in, 0.054 + (deep - 0.054) * 0.30], [G.in - 0.004, 0.054 + (deep - 0.054) * 0.68], [G.in - 0.004, deep],
    ];
    return section.map(([x, inwards], j): Vec3 => {
      // Its ends are rounded off, at the outer corner; its inner side comes up to a hand's depth there.
      const q = Math.max(0, 1 - (j / (section.length - 1)) * 2);
      const round = 0.15 * q ** 3;
      const a = mix(G.from + round * 0.8, G.to - round, k);
      const r = G.r - inwards;
      return [x, MF_WHEELS.rearR - HARTLEY_STOOD + r * Math.sin(a), MF_WHEELS.rearZ + r * Math.cos(a)];
    });
  });
}

/** The mudguards over the back wheels, each with the bolts along it, the bracket it stands on and the round red lamp on top at its back. */
export function addHartleyMudguards(root: THREE.Object3D, M: HartleyMats): void {
  const net = fairNet(guardNet(), { along: 2, across: 1 });
  // (its rows go round from the front and its columns inwards, so its skin is outwards as it stands)
  const left = merged([netSkin(net, { crease: 0.5 }), turnedEdge(net, 'first', { thick: 0.0024, back: 0.006 }), turnedEdge(net, 'last', { thick: 0.0024, back: 0.006 }), turnedEdge(net, 'end', { thick: 0.0024, back: 0.006 }), turnedEdge(net, 'start', { thick: 0.0035, back: 0.010 })]);
  const n = netNormals(net);
  const row = Math.round(net.length * 0.5);
  const bolts = [[4, 7], [10, 7], [16, 7], [22, 7], [28, 7], [row - 2, 10], [row + 2, 10]].map(([i, j]) => { const [p, m] = [net[i][j], n[i][j]]; return turned([p[0] - m[0] * 0.001, p[1] - m[1] * 0.001, p[2] - m[2] * 0.001], [p[0] + m[0], p[1] + m[1], p[2] + m[2]], [[0.0105, 0], [0.0090, 0.0040], [0.0045, 0.0060], [0.0001, 0.0064]], 8); });
  const skin = merged([left, ...bolts]);
  const G = MF_GUARD;
  const [cy, cz] = [MF_WHEELS.rearR - HARTLEY_STOOD, MF_WHEELS.rearZ];
  for (const s of [1, -1]) {
    put(s > 0 ? skin : otherSide(skin), M.paint, root, 'mudguard');
    // The cast bracket on the axle's trumpet that its inner side is bolted to.
    put(merged([
      box(0.026, 0.290, 0.150, s * (G.in - 0.0165), cy + 0.365, cz, 0.004), box(0.090, 0.026, 0.150, s * (G.in - 0.055), cy + 0.232, cz, 0.004), box(0.070, 0.160, 0.030, s * (G.in - 0.060), cy + 0.160, cz, 0.005),
      ...[-0.045, 0.045].map((dz) => boltHead([s * (G.in - 0.028), cy + 0.440, cz + dz], [s * (G.in - 0.038), cy + 0.440, cz + dz], 0.0095)),
    ]), M.grey, root);
    // Its lamp: a red pod on a folded bracket, its lens looking back.
    const a = 1.92;
    const [y, z] = [cy + G.r * Math.sin(a), cz + G.r * Math.cos(a)];
    put(merged([box(0.050, 0.060, 0.030, 0, 0.0350, 0, 0.003).rotateX(Math.PI / 2 - a).translate(s * 0.640, y, z), turned([s * 0.640, y + 0.076, z + 0.036], [s * 0.640, y + 0.076, z - 9], [[0.0001, 0], [0.024, 0.002], [0.0355, 0.012], [0.0385, 0.030], [0.0385, 0.072], [0.0340, 0.072]], 16)]), M.paint, root);
    put(turned([s * 0.640, y + 0.076, z - 0.033], [s * 0.640, y + 0.076, -9], [[0.0350, 0], [0.0350, 0.0055], [0.0250, 0.0085], [0.0120, 0.0095], [0.0001, 0.0098]], 16), M.tail, root, 'guardLamp');
  }
}

/** The footplates: a pressed plate each side with holes to shed the mud, turned up along its front, on a bar from under the gearbox; and the red toolbox. */
export function addHartleyFootplates(root: THREE.Object3D, M: HartleyMats): void {
  const F = HARTLEY_FOOT;
  const w = F.x1 - F.x0;
  for (const s of [1, -1]) {
    const x = s * (F.x0 + F.x1) / 2;
    // Its back outer corner is cut away for the back tyre, which turns 3 cm behind it.
    const outline: [number, number][] = [[F.x0, F.z0 + 0.02], [F.x0 + 0.02, F.z0], [F.cut - 0.02, F.z0], [F.cut, F.z0 + 0.02], [F.cut, -0.340], [F.cut + 0.012, -0.312], [F.x1, -0.262], [F.x1, F.z1], [F.x0, F.z1]];
    const flat = plate((s > 0 ? outline : outline.slice().reverse()).map(([u, z]): [number, number] => [s * u, -z]).reverse(), -0.006, 0.006, 0.001).rotateX(-Math.PI / 2).translate(0, F.y, 0);
    put(merged([flat, box(w - 0.02, F.lip, 0.006, x, F.y + F.lip / 2 - 0.004, F.z1 - 0.003, 0.001), box(F.cut - F.x0 - 0.05, 0.022, 0.005, s * (F.x0 + F.cut) / 2, F.y - 0.013, F.z0 + 0.014, 0.001)]), M.grey, root, 'footplate');
    put(merged([bentTube([[s * 0.13, F.y - 0.010, -0.250], [s * 0.30, F.y - 0.020, -0.250], [s * (F.x1 - 0.03), F.y - 0.020, -0.250]], 0.0135, { bend: 0.03, steps: 2, radial: 7 }), ...[0.30, 0.44].map((u) => boltHead([s * u, F.y - 0.002, -0.250], [s * u, F.y + 0.0045, -0.250], 0.0095))]), M.grey, root);
    const holes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if (i < 4 || j < 2) holes.push(new THREE.CircleGeometry(0.0078, 7).rotateX(-Math.PI / 2).translate(s * (F.x0 + 0.055 + i * 0.052), F.y + 0.0006, F.z1 - 0.085 - j * 0.066 - (i % 2) * 0.030));
    put(merged(holes), M.hole, root);
  }
  const T = HARTLEY_TOOLBOX;
  const [x, y, z] = T.at;
  const [tw, th, td] = T.size;
  put(merged([box(tw, th - 0.022, td, x, y - 0.011, z, 0.004), box(tw + 0.008, 0.026, td + 0.008, x, y + th / 2 - 0.013, z, 0.004), ...[0.026, -0.030].map((dy) => rib(0.004, 0.005, td - 0.045, x + tw / 2 + 0.0008, y - 0.020 + dy, z)), ...[1, -1].map((e) => rib(0.004, 0.056, 0.005, x + tw / 2 + 0.0008, y - 0.022, z + e * (td / 2 - 0.025))), box(0.006, 0.036, 0.022, x + tw / 2 + 0.006, y + th / 2 - 0.022, z, 0.0015)]), M.paint, root, 'toolbox');
  put(merged([-0.09, 0.09].map((dz) => box(0.052, 0.030, 0.026, x - tw / 2 - 0.022, y - 0.052, z + dz, 0.003))), M.grey, root); // the two straps that hold it to the radius rod
  put(merged([rod([x + tw / 2 + 0.004, y + th / 2 - 0.036, z], [x + tw / 2 + 0.017, y + th / 2 - 0.036, z], 0.0045, 6), ...[-0.09, 0.09].map((dz) => rod([x - tw / 2 - 0.004, y + th / 2 - 0.003, z + dz - 0.018], [x - tw / 2 - 0.004, y + th / 2 - 0.003, z + dz + 0.018], 0.0060, 6))]), M.steel, root);
}
