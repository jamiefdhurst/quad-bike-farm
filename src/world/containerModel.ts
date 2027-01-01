// The pit's steel container: a 20 foot shipping container, long left in the field and gone green and rusty, on three railway sleepers. Built in a
// local frame with its length along x, the doors on the +x end, standing on y = 0, so a caller can turn it to any heading. Since #1003 both leaves
// are shut and chained round their inner locking bars, and since #1596 the chain's ends meet in the padlock, rubber closes the leaves on each other and on
// the frame, and every face has steel, paint or rubber of its own (containerPaint.ts).

import * as THREE from 'three';
import { Parts, placement } from './parts.ts';
import { timberTexture } from './kits/timber.ts';
import { bolts, greyedBlack, scaledRust, sheet, steel, type Rect } from './kits/wornSteel.ts';
import { addChainAndLock, addPadlock, lockMaterials } from './entranceKit.ts';
import { FRAME, PLATE, SKIN, frameTexture, gearTexture, skinTexture } from './containerPaint.ts';
import { rustDraws } from './pitOldDraws.ts';
import { skipDraws, streamFor } from './propStreams.ts';

type Mat = THREE.MeshStandardMaterial;

/** The container's materials (`containerMaterials`), each named after its key. */
export interface ContainerMaterials { skin: Mat; frame: Mat; rust: Mat; rubber: Mat; gear: Mat; wood: Mat; chain: Mat; lock: Mat }

export const CONTAINER = { length: 6.06, width: 2.44, height: 2.59, lift: 0.2 };

/**
 * Corrugated sheet as a solid: wave along x from 0 to `length`, up y from 0 to `height`, the crests `depth` out along `crest` (+1 or -1 in z) from the
 * trough's face at z = 0, a `thick` sheet. `steps` divides it along its height, for something to dent.
 */
export function corrugatedGeometry(
  length: number, height: number, { crest = 1, pitch = 0.22, depth = 0.04, thick = 0.012, steps = 1 }: { crest?: number, pitch?: number, depth?: number, thick?: number, steps?: number } = {},
): THREE.ExtrudeGeometry {
  const n = Math.max(1, Math.round(length / pitch));
  const p = length / n;
  const outer: number[][] = [];
  for (let k = 0; k < n; k++) {
    const x = k * p;
    outer.push([x, 0], [x + 0.2 * p, 0], [x + 0.3 * p, depth], [x + 0.7 * p, depth], [x + 0.8 * p, 0]);
  }
  outer.push([length, 0]);
  const pts = [...outer, ...outer.map(([x, z]) => [x, z - thick]).reverse()];
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z * crest)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, steps });
  geo.rotateX(Math.PI / 2); // the shape's y becomes z, its extrusion runs down y
  geo.translate(0, height, 0);
  return geo;
}

/** Pushes a round dent into a corrugated sheet: vertices near (x, y) go `amount` along z in the direction `inward` (+1 or -1), falling off smoothly over `radius`. */
export function dentGeometry<G extends THREE.BufferGeometry>(geo: G, x: number, y: number, radius: number, amount: number, inward: number): G {
  const pos = geo.attributes.position;
  const sigma = radius / 2;
  for (let i = 0; i < pos.count; i++) {
    const r2 = (pos.getX(i) - x) ** 2 + (pos.getY(i) - y) ** 2;
    pos.setZ(i, pos.getZ(i) + inward * amount * Math.exp(-r2 / (2 * sigma * sigma)));
  }
  geo.computeVertexNormals();
  return geo;
}

export const WALL_HEIGHT = CONTAINER.lift + CONTAINER.height - 0.12 - (CONTAINER.lift + 0.16) + 0.02; // the side walls' sheet, between the rails
const SIDE = CONTAINER.length - 0.26; // m: a side's sheet, a centimetre into each post
const END = CONTAINER.width - 0.27; // m: the blind end's
const DEPTH = 0.04; // m: how deep their corrugations are
const PITCH = 0.22; // m: from one to the next
const FRONT = CONTAINER.length / 2; // the door end's face
const BAR_X = FRONT + 0.025; // where the locking bars stand, just clear of the sill and the header they run up over

/** A leaf, by its distance from the middle and its height: its two edges, its foot and its head, the rubber round it, and its ribs, which run across it. */
const LEAF = { in: 0.004, out: 1.06, foot: CONTAINER.lift + 0.182, head: CONTAINER.lift + CONTAINER.height - 0.222, front: FRONT - 0.035, back: FRONT - 0.085, trough: FRONT - 0.081, rib: 0.036, ribs: 5 };
/** A rib's middle, by its number from the foot: where there is flat steel to bolt to. */
const ribY = (k: number): number => LEAF.foot + 0.06 + ((LEAF.head - LEAF.foot - 0.12) * (k + 0.5)) / LEAF.ribs;
/** Each leaf's two locking bars, this far from the middle, and how high the handle on each is. */
const BARS = [{ z: 0.32, handle: 1.62, way: 1 }, { z: 0.79, handle: 1.36, way: -1 }];

/** How many numbers the textures of before #1596 took from each stream, still taken, so what is dealt after them stands and looks as it did. */
function oldTextureDraws(random: () => number, wear: () => number): void {
  skipDraws(random, 2 * 320);
  for (const rust of [0.8, 1]) skipDraws(wear, 40 * 4 + 700 * 3 + Math.ceil(28 * rust) * 7 + Math.ceil(34 * rust) * 4);
  rustDraws(random);
}

/** The container's materials, made once; `random` and `wear` give the numbers they always did, and the paint draws from a stream of its own (#1596). */
export function containerMaterials(random: () => number, wear: () => number = random): ContainerMaterials {
  const lit = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  oldTextureDraws(random, wear);
  const r = streamFor('containerPaint');
  const gear = gearTexture(r);
  const m: ContainerMaterials = {
    skin: lit({ map: skinTexture(r, { side: Math.round(SIDE / PITCH), end: Math.round(END / PITCH), leaf: LEAF.ribs }), metalness: 0.1, side: THREE.DoubleSide }),
    frame: lit({ map: frameTexture(r), metalness: 0.1 }),
    rust: lit({ map: scaledRust(r) }),
    rubber: lit({ map: greyedBlack(r) }),
    gear: lit({ map: gear, metalness: 0.35, roughness: 0.7 }),
    wood: lit({ map: timberTexture(random, 'bare', [92, 76, 58]), roughness: 0.95 }),
    chain: lit({ map: gear, color: 0xc4ad96, metalness: 0.4, roughness: 0.65 }),
    lock: lit({ map: gear, color: 0xe6e2d8, metalness: 0.5, roughness: 0.5 }),
  };
  for (const [k, v] of Object.entries(m)) v.name = k;
  return m;
}

/** Lays a texture of `tile` metres over a geometry by where each face stands, so no two pieces show the same part of it. Returns it with no index. */
function byPlace(geo: THREE.BufferGeometry, tile: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1).sub(a);
    c.fromBufferAttribute(pos, i + 2).sub(a).cross(b);
    const [nx, ny, nz] = [Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)];
    const [u, v] = nx >= ny && nx >= nz ? [2, 1] : ny >= nz ? [0, 2] : [0, 1];
    for (let k = i; k < i + 3; k++) {
      uv[k * 2] = (pos.getComponent(k, u) + pos.getComponent(k, 3 - u - v) * 0.7) / tile;
      uv[k * 2 + 1] = pos.getComponent(k, v) / tile;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Lays a part of the sheets' page over a sheet as it is seen from outside: `across` gives how far along it a point is, left to right. */
function onSkin(geo: THREE.BufferGeometry, [rx, ry, rw, rh]: Rect, across: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const at = Array.from({ length: pos.count }, (_, i) => [across(pos.getX(i), pos.getZ(i)), pos.getY(i)]);
  const [lo, hi] = [0, 1].map((k) => at.reduce(([a, b], p) => [Math.min(a, p[k]), Math.max(b, p[k])], [Infinity, -Infinity]));
  const uv = new Float32Array(pos.count * 2);
  at.forEach(([u, v], i) => {
    uv[i * 2] = (rx + 1.5 + ((u - lo[0]) / (lo[1] - lo[0])) * (rw - 3)) / SKIN.w;
    uv[i * 2 + 1] = 1 - (ry + 1.5 + (1 - (v - hi[0]) / (hi[1] - hi[0])) * (rh - 3)) / SKIN.h;
  });
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** A box between two corners, each given as from and to along x, y and z. */
function between([x0, x1]: number[], [y0, y1]: number[], [z0, z1]: number[]): THREE.BufferGeometry {
  return new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
/** An upright round bar or collar of radius `r` at (x, z) from `y0` to `y1`. */
const upright = (r: number, x: number, z: number, y0: number, y1: number, sides = 8): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, y1 - y0, sides).translate(x, (y0 + y1) / 2, z);

/** One corner casting: thick walls with the oval holes a crane's hooks and a lorry's locks go in, and the dark inside it. `e` and `s` are its end and side, `up` 1 for a top one. */
function addCasting(p: Parts, m: ContainerMaterials, e: number, s: number, up: number): void {
  const [x, y, z] = [e * (CONTAINER.length / 2 + 0.01), CONTAINER.lift + (up ? CONTAINER.height + 0.01 : -0.01), s * (CONTAINER.width / 2 + 0.01)]; // its outer corner
  const rise = up ? -1 : 1;
  const T = 0.025;
  const part = FRAME.parts[['castA', 'castB', 'castC', 'castD'][(e > 0 ? 1 : 0) + (s > 0 ? 2 : 0)]];
  const wall = (w: number, h: number, hole: number, high: number): THREE.BufferGeometry => {
    const shape = new THREE.Shape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => new THREE.Vector2(a, b)));
    const k = (hole - high) / 2;
    shape.holes.push(new THREE.Path().absarc(k, 0, high / 2, -Math.PI / 2, Math.PI / 2, false).absarc(-k, 0, high / 2, Math.PI / 2, Math.PI * 1.5, false));
    return new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -T / 2);
  };
  const add = (geo: THREE.BufferGeometry): unknown => p.add(m.frame, sheet(geo, FRAME, part));
  const mid = y + rise * 0.09;
  add(wall(0.2, 0.18, 0.064, 0.045).rotateY(Math.PI / 2).translate(x - (e * T) / 2, mid, z - s * 0.1));
  add(wall(0.2 - T, 0.18, 0.08, 0.045).translate(x - e * (T + 0.0875), mid, z - (s * T) / 2));
  if (up) add(wall(0.2 - T, 0.2 - T, 0.11, 0.06).rotateX(Math.PI / 2).translate(x - e * (T + 0.0875), y - T / 2, z - s * (T + 0.0875)));
  const [cx, cz] = [x - e * T, z - s * T];
  p.add(m.frame, sheet(between([cx - e * 0.001, cx - e * 0.171], up ? [y - 0.176, y - T - 0.001] : [y + 0.004, y + 0.176], [cz - s * 0.001, cz - s * 0.171]), FRAME, part));
  const dark = (geo: THREE.BufferGeometry): unknown => p.add(m.rubber, byPlace(geo, 1));
  dark(between([cx - e * 0.01, cx + e * 0.006], [mid - 0.03, mid + 0.03], [z - s * 0.06, z - s * 0.14]));
  dark(between([x - e * 0.065, x - e * 0.16], [mid - 0.03, mid + 0.03], [cz - s * 0.01, cz + s * 0.006]));
  if (up) dark(between([x - e * 0.05, x - e * 0.175], [y - T - 0.01, y - T + 0.015], [z - s * 0.075, z - s * 0.15]));
}

/** One leaf on the side `s` (+1 or -1 in z) of the middle, shut: its frame, its ribbed sheet, the rubber round it, its hinges and its locking gear. */
function addLeaf(p: Parts, m: ContainerMaterials, s: number): void {
  const { in: i0, out, foot, head, front, back } = LEAF;
  const z = (...d: number[]): number[] => d.map((v) => s * v);
  const gear = (geo: THREE.BufferGeometry): unknown => p.add(m.gear, byPlace(geo, 0.5));
  const painted = (geo: THREE.BufferGeometry): unknown => p.add(m.frame, sheet(geo, FRAME, FRAME.parts.castA));
  const rubber = (x0: number, x1: number, y: number[], zs: number[]): unknown => p.add(m.rubber, byPlace(between([x0, x1], y, zs), 1));
  // Its frame, the rails 4 mm inside the stiles' faces, and the sheet between them with its ribs across it.
  painted(between([back, front], [foot, head], z(i0, i0 + 0.09)));
  painted(between([back, front], [foot, head], z(out - 0.09, out)));
  painted(between([back + 0.004, front - 0.004], [foot + 0.004, foot + 0.1], z(i0 + 0.08, out - 0.08)));
  painted(between([back + 0.004, front - 0.004], [head - 0.1, head - 0.004], z(i0 + 0.08, out - 0.08)));
  const [low, high] = [foot + 0.06, head - 0.06];
  const ribbed = corrugatedGeometry(high - low, out - i0 - 0.12, { crest: 1, pitch: (high - low) / LEAF.ribs, depth: LEAF.rib, thick: 0.01 });
  ribbed.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  ribbed.translate(LEAF.trough, low, s > 0 ? i0 + 0.06 : -(out - 0.06));
  p.add(m.skin, onSkin(ribbed, s > 0 ? SKIN.parts.leafA : SKIN.parts.leafB, (_x, zz) => -zz));
  // The rubber: squeezed into the gap to the post, the sill and the header, and where the leaves meet, a bead on each and a lip on one lapped over the other.
  const step = s > 0 ? 0 : 0.005; // the two leaves' never on one plane where they meet
  rubber(FRONT - 0.078, FRONT - 0.044, [foot - 0.01, head + 0.01], z(out - 0.01, out + 0.03));
  rubber(FRONT - 0.074 + step, FRONT - 0.048 - step, [foot - 0.03 - step, foot + 0.008 - step], z(-0.006, out + 0.01));
  rubber(FRONT - 0.074 + step, FRONT - 0.048 - step, [head - 0.008 + step, head + 0.03 + step], z(-0.006, out + 0.01));
  rubber(...(s > 0 ? [FRONT - 0.058, FRONT - 0.042] as const : [FRONT - 0.079, FRONT - 0.061] as const), [foot + 0.012, head - 0.012], z(-0.0035, 0.03));
  if (s > 0) {
    rubber(front - 0.003, front + 0.005, [foot + 0.005, head - 0.005], [-0.022, 0.034]);
    bolts(p, m.gear, [0.5, 1.2, 1.84, 2.46].map((y) => [front + 0.005, y, 0.022]), [1, 0, 0], 0.01, 'dome');
  }
  // The hinges: a pin between two lugs on the post, and a cranked blade off it bolted to the stile.
  for (const y of [0.58, 1.2, 1.84, 2.4]) {
    const pin = [BAR_X - 0.005, s * 1.13] as const;
    for (const d of [-1, 1]) painted(between([FRONT - 0.005, FRONT + 0.042], [y + d * 0.064, y + d * 0.094], z(1.106, 1.154)));
    gear(upright(0.009, ...pin, y - 0.108, y + 0.104, 8));
    gear(upright(0.014, ...pin, y + 0.1, y + 0.112, 8));
    painted(upright(0.021, ...pin, y - 0.058, y + 0.058));
    const blade = [[1.13, 0.016], [1.05, 0.016], [1.034, -0.024], [0.974, -0.024], [0.974, -0.039], [1.043, -0.039], [1.06, 0.005], [1.13, 0.005]];
    const shape = new THREE.Shape(blade.map(([a, x]) => new THREE.Vector2(FRONT + x, -s * a)));
    painted(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y - 0.05, 0));
    bolts(p, m.gear, [[FRONT - 0.024, y - 0.028, s * 1.0], [FRONT - 0.024, y + 0.028, s * 1.0]], [1, 0, 0], 0.015);
  }
  // Two locking bars up over the sill and the header, each in three bearings bolted to a rib, its cam in the jaws of a keeper at top and bottom.
  for (const b of BARS) {
    const bz = s * b.z;
    const way = s * b.way; // the way its handle folds: towards the leaf's other bar
    gear(upright(0.017, BAR_X, bz, CONTAINER.lift + 0.035, CONTAINER.lift + CONTAINER.height - 0.055, 12));
    for (const y of [0, 2, 4].map(ribY)) {
      const rib = LEAF.trough + LEAF.rib;
      gear(between([rib - 0.005, rib + 0.007], [y - 0.026, y + 0.026], [bz - 0.056, bz + 0.056]));
      gear(between([rib, BAR_X - 0.012], [y - 0.02, y + 0.02], [bz - 0.016, bz + 0.016]));
      gear(upright(0.026, BAR_X, bz, y - 0.024, y + 0.024, 10));
      bolts(p, m.gear, [[rib + 0.007, y, bz - 0.041], [rib + 0.007, y, bz + 0.041]], [1, 0, 0], 0.015);
    }
    for (const y of [CONTAINER.lift + 0.085, CONTAINER.lift + CONTAINER.height - 0.11]) {
      const face = FRONT - 0.004;
      gear(upright(0.025, BAR_X, bz, y - 0.02, y + 0.02, 10));
      gear(between([BAR_X - 0.012, BAR_X + 0.012], [y - 0.013, y + 0.013], [bz, bz + way * 0.062]));
      gear(between([face - 0.004, face + 0.008], [y - 0.045, y + 0.045], [bz + way * 0.008, bz + way * 0.1]));
      for (const d of [-1, 1]) gear(between([face, BAR_X + 0.02], [y + d * 0.017, y + d * 0.03], [bz + way * 0.032, bz + way * 0.07]));
      bolts(p, m.gear, [-0.03, 0.03].map((d) => [face + 0.008, y + d, bz + way * 0.085]), [1, 0, 0], 0.014);
    }
    // The handle: a hub pinned to the bar, a flat arm off it, and the catch on the leaf its end is held in.
    const y = b.handle;
    gear(upright(0.029, BAR_X, bz, y - 0.027, y + 0.027, 10));
    gear(between([BAR_X + 0.01, BAR_X + 0.038], [y - 0.012, y + 0.012], [bz, bz + way * 0.04]));
    gear(between([BAR_X + 0.03, BAR_X + 0.042], [y - 0.017, y + 0.017], [bz + way * 0.01, bz + way * 0.37]));
    const at = bz + way * 0.3;
    gear(between([LEAF.trough - 0.001, BAR_X + 0.026], [y - 0.045, y - 0.021], [at - 0.022, at + 0.022]));
    gear(between([LEAF.trough - 0.005, LEAF.trough + LEAF.rib + 0.008], [y - 0.06, y + 0.06], [at - 0.034, at + 0.034]));
    gear(between([BAR_X + 0.02, BAR_X + 0.056], [y - 0.041, y - 0.025], [at - 0.018, at + 0.018]));
    gear(between([BAR_X + 0.048, BAR_X + 0.06], [y - 0.05, y + 0.012], [at - 0.022, at + 0.022]));
    bolts(p, m.gear, [[LEAF.trough + LEAF.rib + 0.008, y + 0.042, at]], [1, 0, 0], 0.016);
    if (s < 0 && b.way > 0) { // the lock it was left with, long since rusted solid, through an eye under the catch
      p.add(m.gear, byPlace(new THREE.TorusGeometry(0.014, 0.004, 6, 12).translate(BAR_X + 0.04, y - 0.055, at), 0.5));
      const lock = new Parts();
      addPadlock(lock, { lock: m.gear, dark: m.rubber }, 0, y - 0.0995, 0);
      p.merge(lock, placement(BAR_X + 0.04, 0, at, Math.PI / 2));
    }
  }
}

/**
 * The container: `{ group, boxes }`. `boxes` are its colliders in its own frame ([x, y, z, half x, half y, half z]).
 * `random` deals the dents' places.
 */
export function buildContainer(m: ContainerMaterials, random: () => number): { group: THREE.Group, boxes: number[][], nearSide: number, leaves: number[] } {
  const { length: L, width: W, height: H, lift } = CONTAINER;
  const top = lift + H;
  const p = new Parts();
  const frame = (side: string, size: number[], at: number[], ends = side): void => steel(p, m.frame, FRAME, side, size, at, [0, 0, 0], { ends });
  // Sleepers it stands on (sunk into the ground below).
  for (const x of [-2.3, 0, 2.3]) p.box(m.wood, 0.24, 0.55, W + 0.3, x, lift - 0.27, 0, 0, 0.6);
  // The frame: the corner posts with their castings, and between them, 4 mm inside their faces, the bottom and top side rails, the sills and the headers.
  for (const s of [-1, 1]) {
    frame(s > 0 ? 'railA' : 'railB', [L - 0.36, 0.156, 0.116], [0, lift + 0.082, s * (W / 2 - 0.062)]);
    frame('railA', [L - 0.36, 0.116, 0.116], [0, top - 0.062, s * (W / 2 - 0.062)]);
    for (const e of [-1, 1]) {
      frame('castA', [0.136, H - 0.33, 0.136], [e * (L / 2 - 0.068), lift + H / 2, s * (W / 2 - 0.068)]); // into the castings, and no further, as you see into those
      for (const up of [0, 1]) addCasting(p, m, e, s, up);
    }
  }
  for (const e of [-1, 1]) {
    frame('castB', [0.126, 0.152, W - 0.25], [e * (L / 2 - 0.067), lift + 0.084, 0], e > 0 ? 'sillA' : 'sillB');
    frame('castB', [0.126, 0.194, W - 0.25], [e * (L / 2 - 0.067), top - 0.103, 0], e > 0 ? 'headA' : 'headB');
  }
  // Cross members under the floor, then the floor itself.
  for (let i = 0; i < 9; i++) p.add(m.rust, byPlace(new THREE.BoxGeometry(0.1, 0.09, W - 0.2).translate(-L / 2 + 0.5 + i * 0.64, lift + 0.105, 0), 1.2));
  p.box(m.wood, L - 0.2, 0.05, W - 0.2, 0, lift + 0.185, 0, 0, 1.2);
  // The roof sheet with its pressed ribs.
  p.add(m.frame, sheet(new THREE.BoxGeometry(L - 0.2, 0.04, W - 0.2).translate(0, top - 0.03, 0), FRAME, FRAME.parts.castA, { ends: FRAME.parts.roof }));
  for (let i = 0; i < 7; i++) frame('castA', [0.12, 0.025, W - 0.36], [-L / 2 + 0.55 + i * 0.83, top, 0]);
  // The corrugated walls: both sides (the near one dented), and the blind end.
  const yb = lift + 0.15;
  const nearSide = random() < 0.5 ? 1 : -1;
  for (const s of [-1, 1]) {
    const geo = corrugatedGeometry(SIDE, WALL_HEIGHT, { crest: s, pitch: PITCH, depth: DEPTH, steps: s === nearSide ? 14 : 1 });
    if (s === nearSide) {
      dentGeometry(geo, SIDE * (0.2 + random() * 0.15), WALL_HEIGHT * 0.5, 0.7, 0.05, -s);
      dentGeometry(geo, SIDE * (0.75 + random() * 0.1), WALL_HEIGHT * 0.12, 0.55, 0.07, -s);
    }
    geo.translate(-SIDE / 2, yb, s * (W / 2 - 0.015) - s * DEPTH);
    p.add(m.skin, onSkin(geo, s > 0 ? SKIN.parts.sideA : SKIN.parts.sideB, (x) => s * x));
  }
  const blind = corrugatedGeometry(END, WALL_HEIGHT, { crest: 1, pitch: PITCH, depth: DEPTH });
  blind.rotateY(-Math.PI / 2);
  blind.translate(-L / 2 + 0.015 + DEPTH, yb, -END / 2);
  p.add(m.skin, onSkin(blind, SKIN.parts.end, (_x, z) => z));
  // The leaves, both shut (#1003), and the approval plate riveted to a rib of one.
  for (const s of [1, -1]) addLeaf(p, m, s);
  const plateX = LEAF.trough + LEAF.rib;
  p.add(m.skin, onSkin(between([plateX - 0.004, plateX + 0.004], [ribY(1) - 0.075, ribY(1) + 0.075], [-0.705, -0.405]), PLATE, (_x, z) => -z));
  bolts(p, m.gear, [-0.69, -0.42].flatMap((z) => [-0.062, 0.062].map((y) => [plateX + 0.004, ribY(1) + y, z])), [1, 0, 0], 0.01, 'dome');
  // A chain round the two inner locking bars, resting on their middle bearings under the handles, its ends in the padlock: someone has made sure it stays shut (#1003).
  const chain = new Parts();
  addChainAndLock(chain, { chain: m.chain, lock: m.lock, dark: m.rubber }, ribY(2) + 0.024 + 0.021, 2 * BARS[0].z, { bar: 0.017 });
  p.merge(chain, placement(BAR_X, 0, 0, Math.PI / 2));
  const group = p.build();
  group.name = 'container';
  const boxes = [[0, lift + H / 2 - 0.05, 0, L / 2, H / 2 + 0.05, W / 2]];
  return { group, boxes, nearSide, leaves: [0, 0] };
}
