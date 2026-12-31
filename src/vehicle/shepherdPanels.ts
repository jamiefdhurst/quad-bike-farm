import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, rod, sweepGeometry } from './quadGeometry.ts';
import { box, flipX, laid, merged, pair, put, strip, weldedTube } from './quadPieces.ts';
import { boltHead, plate, rib, roundedOutline, turned } from './barPieces.ts';
import { bothSides, fairNet, netSkin, otherSide, seatPart, thinPanel, turnedEdge, type Net } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { decalSheet, MAKER_FOR, type SheetPlace } from './detail/decals.ts';
import { AG_BARS_AT, AG_FRONT_FENDER, AG_FRONT_FLAP, AG_PANEL, AG_REAR_FENDER, AG_REAR_FLAP, AG_REAR_RACK, AG_SEAT, AG_SEAT_SPLIT, AG_STRAP, AG_TAIL, AG_TANK, type GuardRow } from './shepherdBody.ts';

// The farm bike's plastics, tank and seat (#2339), drawn through the points shepherdBody.ts measured: the slab-sided tank with its raised pads, the covers under
// the seat, the seat with its hump, the two mudguards with their flaps, the rack behind and what stands under it.

const BARE = [0, -AG_BARS_AT[1], -AG_BARS_AT[2]] as const;

// Tank -------------------------------------------------------------------------

/** The tank's left half as a net, from its tail forward and from its crown down round to the middle underneath: a broad top, a slope, then a side that leans in under. */
export function tankNet(): Net {
  const rows = AG_TANK.stations.map(({ z, y1, w, mid, y0, roof = y0 + 0.030 }): Vec3[] => {
    const down = y1 - mid;
    return [
      [0, y1, z], [w * 0.40, y1 - 0.004, z], [w * 0.74, y1 - down * 0.13, z], [w * 0.935, y1 - down * 0.40, z], [w * 0.985, y1 - down * 0.74, z], [w, mid, z],
      [w * 0.985, mid - (mid - y0) * 0.45, z], [w * 0.90, mid - (mid - y0) * 0.82, z], [w * 0.74, y0, z], [w * 0.38, roof - 0.012, z], [0, roof, z], // the tunnel over the frame's tube, a round arch
    ];
  });
  const flat = (row: readonly Vec3[], dz: number, k: number): Vec3[] => { const [, y] = [0, (row[0][1] + row[8][1]) / 2]; return row.map(([x, h, z]): Vec3 => [x * k, y + (h - y) * k, z + dz]); };
  const shut = (row: readonly Vec3[], dz: number, k: number): Vec3[] => row.map((p, i): Vec3 => { const q = row[row.length - 1 - i]; return [p[0] + (q[0] - p[0]) * k / 2, p[1] + (q[1] - p[1]) * k / 2, p[2] + dz]; }); // its outside met by the tunnel's wall, so the tunnel stays open
  const [tail, nose] = [rows[0], rows[rows.length - 1]];
  return [flat(tail, -0.004, 0.02), flat(tail, -0.003, 0.82), ...rows, shut(nose, 0.004, 0.30), shut(nose, 0.005, 1)];
}

/**
 * A land pressed up out of the tank's shoulder on side `s`, `high` proud of it: from `up` radians above level down to `down`, seen from the tank's middle, between the
 * lines `z0` and `z1` at its top, leaning back `lean` towards its foot. Its face is met on the tank all over, a little in from its edges, so none of it sinks into the curve.
 */
function land(onto: THREE.Mesh, s: number, up: number, down: number, [z0, z1]: readonly [number, number], lean: number, high: number): THREE.BufferGeometry {
  const ray = new THREE.Raycaster();
  const at = (k: number, z: number, off: number): number[] => {
    const a = up + (down - up) * k;
    const out = new THREE.Vector3(s * Math.cos(a), Math.sin(a), 0);
    const from = new THREE.Vector3(0, 0.815, z - lean * k);
    ray.set(from.clone().addScaledVector(out, 0.5), out.clone().negate());
    const hit = ray.intersectObject(onto, false)[0];
    if (!hit) throw new TypeError('shepherdPanels: a land hangs off the tank');
    return hit.point.addScaledVector(out, off).toArray();
  };
  const IN = 0.0035;
  const ks = [0, 0.33, 0.67, 1];
  const low = [...ks.map((k) => at(k, z0, -0.002)), ...ks.map((k) => at(1 - k, z1, -0.002))];
  const top = [...ks.map((k) => at(0.05 + 0.9 * k, z0 - IN, high)), ...ks.map((k) => at(0.95 - 0.9 * k, z1 + IN, high))];
  const n = low.length;
  const quads = [...[0, 1, 2].map((i) => [top[i], top[i + 1], top[n - 2 - i], top[n - 1 - i]]), ...low.map((_, i) => [low[i], low[(i + 1) % n], top[(i + 1) % n], top[i]])];
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(quads.flatMap(([a, b, c, d]) => (s > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c])).flat(), 3));
  return toCreasedNormals(g, 0.5);
}

/** The colours of its stickers: a warm orange, near black, sand and yellow. */
const [WARM, DARK, SAND, YELLOW] = ['#f0601a', '#16161c', '#d8a05a', '#f7d11c'];
/** Where the tank's band lies: its middle, how much it drops as it comes forward, and its top edge at z. */
const BAND = { y: 0.782, z: 0.036, slope: 0.17, top: (z: number): number => 0.819 - 0.17 * (z - 0.036) };
/** Flat on a panel, a sticker would count as a crevice all over and be buried in dried mud (numberPlates.ts). */
const NOOK = 0.12;

/** The tank with its cap set over to the left, the pads down its flanks and its stickers; and the covers under the seat with theirs, printed on the one sheet. */
export function addShepherdTank(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const shell = bothSides(netSkin(fairNet(tankNet(), { along: 2, across: 1 }), { crease: 0.55 }));
  const tank = put(shell, paint, root, 'tank');
  tank.updateMatrixWorld(true);
  const pads = [1, -1].flatMap((s) => Array.from({ length: 5 }, (_, i) => {
    const z = 0.104 - i * 0.037;
    return strip(land(tank, s, 0.98 - i * 0.05, [0.66, 0.56][i] ?? 0.30 - i * 0.01, [z, z - 0.027], 0.010, 0.0056)); // down to just over the band, the first two only as far as its letters
  }));
  tank.geometry = merged([shell, ...pads]);

  const C = AG_TANK.cap;
  const down = new THREE.Raycaster(new THREE.Vector3(C.x, 2, C.z), new THREE.Vector3(0, -1, 0)).intersectObject(new THREE.Mesh(shell, paint), false)[0];
  if (!down?.face) throw new TypeError('shepherdPanels: the cap is off the tank');
  const cap = put(merged([
    turned([0, -0.008, 0], [0, 1, 0], [[C.r + 0.004, 0], [C.r + 0.004, 0.0095], [C.r, 0.0110], [C.r - 0.001, 0.0185], [C.r - 0.004, 0.0210], [0.0170, 0.0220], [0.0160, 0.0205], [0.0001, 0.0205]], 20),
    ...[0, 1, 2, 3].map((i) => rib(0.010, 0.0070, 0.0042, C.r - 0.001, 0.0065, 0).applyMatrix4(new THREE.Matrix4().makeRotationY((i / 4 + 0.125) * Math.PI * 2))), // finger holds round it
    rib(0.0040, 0.0060, 0.0240, 0, 0.0145, 0), // the lock's lid across its middle
  ]), MAT.plastic, root, 'tankCap');
  cap.position.copy(down.point);
  cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), down.face.normal);

  // The covers: a flat panel each side, pointed at the back, with its edge turned in.
  const covers = new Map<number, THREE.Mesh>();
  const { top, foot } = AG_PANEL;
  const net = fairNet(top.map((p, i): Vec3[] => { const q = foot[i]; return [0, 0.07, 0.5, 0.93, 1].map((t): Vec3 => [p[0] + (q[0] - p[0]) * t + (t === 0 || t === 1 ? -0.004 : 0.003), p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }).reverse(), { along: 1, across: 1 });
  const left = thinPanel(net, { thick: 0.003, back: 0.010, crease: 0.35 });
  for (const s of [1, -1]) covers.set(s, put(s > 0 ? left : otherSide(left), paint, root, 'sidePanel'));

  const both = (kind: string, opts: object) => [true, false].map((lead) => ({ kind, opts: { ...opts, lead } }));
  const { material, places } = decalSheet([
    ...both('slash', { text: 'Shepherd', colours: [WARM, DARK, SAND], ink: YELLOW }), ...both('stack', { text: 'RS', colours: ['#f9a81c', WARM, DARK] }), ...both('plaque', { maker: MAKER_FOR.shepherd, model: '200', colours: [WARM, DARK, YELLOW] }),
  ], 0.35);
  const on = (mesh: THREE.Mesh, s: number, size: readonly [number, number], y: number, z: number, steps: readonly [number, number], { u, v }: SheetPlace, off = 0, slope = 0): THREE.BufferGeometry => {
    mesh.updateMatrixWorld(true);
    const g = laid(size, mesh, [s * 0.5, y, z], [-s, 0, 0], [0, slope, -s], steps, { across: u, crop: v });
    if (!g) throw new TypeError('shepherdPanels: a sticker hangs over its panel’s edge');
    return g.translate(s * (off - 0.0010), 0, 0).toNonIndexed(); // (it is laid 2 mm off)
  };
  const bare = new THREE.Mesh(shell, paint);
  // Its big capitals step down towards the front on both sides, over the front end of the band.
  const flash = [1, -1].flatMap((s) => { const i = s > 0 ? 0 : 1; return [on(bare, s, [0.264, 0.074], BAND.y, BAND.z + 0.004, [13, 5], places[i], 0.0042, s * BAND.slope), on(bare, s, [0.132, 0.161], 0.816, 0.106, [6, 6], places[2 + i], 0.0062)]; });
  put(mergeGeometries(flash), material, root, 'tankFlash').userData.wearNookMax = NOOK;
  for (const s of [1, -1]) {
    const cover = covers.get(s);
    if (cover) put(on(cover, s, [0.214, 0.0494], 0.613, -0.272, [5, 1], places[s > 0 ? 4 : 5], 0, s * 0.16), material, root, 'badge').userData.wearNookMax = NOOK;
  }
}

// Seat -------------------------------------------------------------------------

/** The seat's left half from its tail forward, from the middle out over the edge and down the side. Its hump is stitched in pleats. */
export const seatNet = (): Net => AG_SEAT.slice().reverse().map(({ z, w, y0, y1 }): Vec3[] => {
  const deep = y1 - y0;
  return [[0, y1, z], [w * 0.42, y1, z], [w * 0.74, y1 - 0.005, z], [w * 0.92, y1 - Math.min(0.022, deep * 0.3), z], [w, y1 - Math.min(0.050, deep * 0.6), z], [w * 0.985, y0 + deep * 0.12, z], [w * 0.95, y0, z]];
});

/** How low the seat's base is along its middle: over the back tyre with the springs right down. */
const UNDER = 0.794;

/** The seat in one cover, parted where hers begins, the pleats over its hump, and the strap across it. */
export function addShepherdSeat(root: THREE.Object3D, MAT: MatSet, seatMat: THREE.Material): void {
  const net = seatNet();
  put(seatPart(net, AG_SEAT_SPLIT, UNDER, false), seatMat, root, 'seat');
  const top = new THREE.Mesh(bothSides(netSkin(fairNet(net, { along: 2, across: 2 }))), seatMat);
  top.updateMatrixWorld(true);
  const down = new THREE.Raycaster();
  const over = (x: number, z: number): Vec3 => { down.set(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0)); const hit = down.intersectObject(top, false)[0]; if (!hit) throw new TypeError('shepherdPanels: a pleat runs off the seat'); return [x, hit.point.y - 0.0010, z]; };
  // Its pleats: five short rolls fore and aft over the hump, fanned out to the back, with a seam across in front of them.
  const pleats = [-2, -1, 0, 1, 2].map((i) => sweepGeometry([0, 0.25, 0.5, 0.75, 1].map((k) => new THREE.Vector3(...over(i * (0.036 + 0.012 * k), -0.456 - 0.100 * k))), (t) => 0.0052 * Math.sin(Math.PI * (0.08 + 0.84 * t)) ** 0.4, { radial: 5 }));
  pleats.push(sweepGeometry([-1, -0.5, 0, 0.5, 1].map((k) => new THREE.Vector3(...over(k * 0.112, -0.446 + k * k * 0.006))), 0.0024, { radial: 4 }));
  put(merged([seatPart(net, AG_SEAT_SPLIT, UNDER, true), ...pleats]), seatMat, root, 'pillionSeat');
  const S = AG_STRAP;
  // Over the seat, down its sides and in under its base.
  const side = (s: number): Vec3[] => [[s * 0.1350, 0.645, S.z], [s * 0.1485, 0.668, S.z], [s * 0.1510, 0.740, S.z], [s * 0.1440, 0.800, S.z]];
  const run = [...side(-1), [-S.half, S.y - 0.004, S.z], [0, S.y, S.z], [S.half, S.y - 0.004, S.z], ...side(1).reverse()].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const band = sweepGeometry(new THREE.CatmullRomCurve3(run, false, 'centripetal').getPoints(18), 0.0030, { radial: 4 });
  const { position } = band.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, S.z + (position.getZ(i) - S.z) * 4.2); // a flat band, 2.5 cm wide
  put(band, MAT.rubber, root, 'grabStrap');
}

// Mudguards ---------------------------------------------------------------------

/** A mudguard's left half as a net along its middle line, out from the crown over a crease and down its edge. Its rows run forward. */
export function guardNet(rows: readonly GuardRow[]): Net {
  const line = rows[0][0] < rows[rows.length - 1][0] ? rows : rows.slice().reverse();
  return line.map(([z, y, half, drop], i): Vec3[] => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nz, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
    return ([[0, 0], [0.62, 0.02], [0.72, 0.17], [0.90, 0.46], [1, 1]] as const).map(([k, d]): Vec3 => [half * k, y - ny * drop * d, z - nz * drop * d]);
  });
}
const guard = (rows: readonly GuardRow[]): THREE.BufferGeometry => bothSides(thinPanel(fairNet(guardNet(rows), { along: 1, across: 1, sharpCols: [2] }), { edges: ['first', 'last', 'end'], thick: 0.0028, back: 0.007 }));
/** A rubber flap 4 mm thick through [z, y, half width] from its top down, its foot rounded off, its edges bent `curlOf` its half width forward. */
function flap(rows: readonly (readonly [number, number, number])[], curlOf: (w: number) => number): THREE.BufferGeometry {
  const face = (dz: number): Vec3[][] => rows.map(([z, y, w]): Vec3[] => { const curl = curlOf(w); return [[-w, y, z + curl + dz * 0.5], [-w * 0.72, y, z + curl * 0.3 + dz], [0, y, z + dz], [w * 0.72, y, z + curl * 0.3 + dz], [w, y, z + curl + dz * 0.5]]; });
  const net = face(0.002);
  return merged([netSkin(net), netSkin(face(-0.002), { flip: true }), turnedEdge(net, 'last', { thick: 0.004, back: 0 })]);
}

/** The high front mudguard and the flap on its foot, in the bars' frame: they turn with them, and the wheel rises into it. */
export function addShepherdFrontFender(bars: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  put(guard(AG_FRONT_FENDER).translate(...BARE), paint, bars, 'frontFender');
  put(merged([
    flap(AG_FRONT_FLAP, (w) => 3.3 * w * w), box(0.090, 0.012, 0.060, 0, 0.838, 0.466, 0.003), // the block it is bolted up to the lower yoke by
    ...[-0.026, 0.026].map((x) => boltHead([x, 0.486, 0.2470], [x, 0.486, 0.2300], 0.0065)),
  ]).translate(...BARE), MAT.rubber, bars);
}

/** The other face of a thin skin, for one seen from both sides in a material that isn't. */
function flipped(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = otherSide(g).applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  o.computeVertexNormals();
  return o;
}

/** The rear mudguard with its flap, the racks over it, the box between them, and at the tail the lamp, its indicators and the plate's bracket. */
export function addShepherdRear(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, rack: THREE.Material, twine: THREE.Material): void {
  put(guard(AG_REAR_FENDER), paint, root, 'rearFender');
  put(merged([flap(AG_REAR_FLAP, () => 0.010), ...[-0.036, 0.036].map((x) => boltHead([x, 0.710, -0.948], [x, 0.716, -0.976], 0.0060))]), MAT.rubber, root, 'mudFlap');
  // Under the seat a black inner guard carries on down in front of the wheel, between it and the engine.
  const inner = bothSides(netSkin(([[-0.262, 0.440], [-0.284, 0.560], [-0.336, 0.668], [-0.420, 0.738], [-0.500, 0.776]] as const).map(([z, y]): Vec3[] => [[0, y, z], [0.060, y - 0.002, z], [0.076, y - 0.014, z - 0.010]]).reverse(), { crease: 0.7 }));
  put(merged([inner, flipped(inner)]), MAT.plastic, root);
  const R = AG_REAR_RACK;
  const T = 0.0080;
  const { x, y, z0, z1, bars } = R.inner;
  const across = (z: number): THREE.BufferGeometry => weldedTube([[-x, y, z], [x, y, z]], 0.0055, 0.0060, { radial: 5, steps: 1 });
  const legs = [1, -1].flatMap((s) => ([[-0.650, 0.163, 0.882, -0.660], [-0.956, 0.2055, 0.888, -0.968]] as const).map(([z, tx, ty, tz]) => rod([s * x, y, z], [s * tx, ty, tz], 0.0050, 5))); // the flat frame's feet, out to the loop
  put(merged([
    bentTube([...R.side, ...flipX(R.side).reverse().slice(1)], T, { bend: 0.045, steps: 2, radial: 6 }), ...pair(R.under, T, { bend: 0.035, steps: 2, radial: 6 }),
    bentTube([[0, y, z0], [x, y, z0], [x, y, z1], [-x, y, z1], [-x, y, z0], [0, y, z0]], 0.0060, { bend: 0.022, steps: 2, radial: 5 }), ...bars.map(across), ...legs,
    rod([-0.140, 0.760, -0.690], [0.140, 0.760, -0.690], 0.0060, 6), // across under the mudguard
    ...[1, -1].flatMap((s) => [plate(roundedOutline(0.052, 0.040, 0.012, 2), -0.002, 0.004, 0.0006).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * 0.128, 0.752, -0.612)), box(0.050, 0.010, 0.022, s * 0.105, 0.748, -0.612, 0.002)]),
    ...[1, -1].flatMap((s) => [-0.770, -0.890].map((z) => rib(0.0260, 0.0028, 0.0220, s * (x - 0.017), y - 0.004, z))), // the tabs to bolt something down to
  ]), rack, root);
  // The box for its tools on the mudguard, and the black of the lamps.
  const L = AG_TAIL;
  const [ix, iy, iz] = L.indicator;
  put(merged([
    box(0.176, 0.046, 0.152, 0, 0.842, -0.800, 0.008), box(0.184, 0.010, 0.160, 0, 0.8680, -0.800, 0.003),
    ...[1, -1].flatMap((s) => [rod([s * 0.045, 0.784, -0.944], [s * (ix - 0.018), iy - 0.004, iz + 0.022], 0.0085, 7), box(0.040, 0.042, 0.032, s * ix, iy, iz + 0.012, 0.006)]),
  ]), MAT.plastic, root);
  put(merged([box(0.104, 0.074, 0.022, 0, L.y, L.z + 0.018, 0.005), box(0.060, 0.022, 0.050, 0, 0.782, -0.944, 0.003)]), MAT.plastic, root, 'tailHousing');
  put(merged([box(0.096, 0.066, 0.022, 0, L.y, L.z - 0.002, 0.006), rib(0.082, 0.0024, 0.0026, 0, L.y - 0.006, L.z - 0.0135), ...[-0.024, 0.024].map((h) => rib(0.0022, 0.054, 0.0024, h, L.y, L.z - 0.0133))]), MAT.tail, root, 'tailLight');
  put(merged([1, -1].map((s) => box(0.040, 0.040, 0.022, s * ix, iy, iz - 0.014, 0.005))), AMBER(), root, 'indicator');
  put(merged([
    plate([[-0.054, 0.012], [0.054, 0.012], [0.054, -0.012], [0.040, -0.024], [-0.040, -0.024], [-0.054, -0.012]], -0.0012, 0.0024, 0.0005).applyMatrix4(new THREE.Matrix4().makeRotationX(0.62).setPosition(0, 0.722, -0.976)),
    rib(0.030, 0.050, 0.0024, 0, 0.744, -0.965),
  ]), MAT.alloy, root, 'numberPlate');
  put(merged([...[0, 1, 2, 3].map((i) => new THREE.TorusGeometry(0.0098, 0.0022, 3, 7).rotateY(i % 2 ? 0.25 : -0.2).translate(0.2094, 0.8874, -0.905 + i * 0.0040)), rod([0.2150, 0.8810, -0.898], [0.2170, 0.8560, -0.902], 0.0018, 4)]), twine, root, 'twine');
}

/** The indicators' lenses, all four. */
export const AMBER = (): THREE.Material => paletteMaterial('plastic', { colour: 0xe07a14 });
