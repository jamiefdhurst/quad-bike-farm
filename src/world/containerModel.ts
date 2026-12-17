// The pit's steel container: a 20 foot shipping container, long left in the field and gone green and rusty, on three railway sleepers. Built in a
// local frame with its length along x, the doors on the +x end, standing on y = 0, so a caller can turn it to any heading. Since #1003 both leaves
// are shut and chained through their inner handles with a padlock, and the paint is faded and chalked with rust breaking through.

import * as THREE from 'three';
import { Parts, placement } from './parts.js';
import { rustTexture, plateTexture, stencilTexture } from './quarryTextures.ts';
import { paintedSteelTexture } from './kits/metal.js';
import { timberTexture } from './kits/timber.js';
import { addChainAndLock, lockMaterials } from './entranceKit.ts';

type Mat = THREE.MeshStandardMaterial;

/** The container's materials (`containerMaterials`), each named after its key. */
export interface ContainerMaterials {
  wall: Mat; leaf: Mat; frame: Mat; rust: Mat; dark: Mat; bar: Mat; wood: Mat; stencil: Mat; plate: Mat; chain: THREE.Material; lock: THREE.Material;
}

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

/** A copy of `tex` stretched so one tile covers a corrugated sheet `h` metres tall, whose v runs from 1 - h at its foot to 1 at its top. */
function tallSheet(tex: THREE.Texture, h: number): THREE.Texture {
  const t = tex.clone();
  t.repeat.set(1, 1 / h);
  t.offset.set(0, (h - 1) / h);
  t.needsUpdate = true;
  return t;
}

export const WALL_HEIGHT = CONTAINER.lift + CONTAINER.height - 0.12 - (CONTAINER.lift + 0.16) + 0.02; // the side walls' sheet, between the rails
export const LEAF_HEIGHT = 2.17; // a door leaf's sheet

/** The container's materials, made once; `wear` draws the years of standing (#1003), `random` what it drew before. */
export function containerMaterials(random: () => number, wear: () => number = random): ContainerMaterials {
  const lit = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  const paint = paintedSteelTexture(random, '#647d6a', 0.6, { wear, chalk: 0.9, rust: 0.8 }); // the green faded and chalky, rust coming through
  const m: ContainerMaterials = {
    wall: lit({ map: tallSheet(paint, WALL_HEIGHT), roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide }),
    leaf: lit({ map: tallSheet(paint, LEAF_HEIGHT), roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide }),
    frame: lit({ map: paintedSteelTexture(random, '#4b6052', 0.9, { wear, chalk: 0.6, rust: 1 }), roughness: 0.85, metalness: 0.15 }),
    rust: lit({ map: rustTexture(random), roughness: 0.9 }),
    dark: lit({ color: 0x1f1f1d, roughness: 0.9 }),
    bar: lit({ color: 0x7d7a72, metalness: 0.5, roughness: 0.6 }), // the locking bars' galvanising gone dull
    wood: lit({ map: timberTexture(random, 'bare', [92, 76, 58]), roughness: 0.95 }),
    stencil: lit({ map: stencilTexture(['GRVL 204118 6', '22G1']), roughness: 0.8, transparent: true, opacity: 0.55, depthWrite: false }), // half worn off
    plate: lit({ map: plateTexture(['CSC SAFETY', 'APPROVAL', 'GB/6047']), roughness: 0.6, metalness: 0.3 }),
    ...(({ chain, lock }) => ({ chain, lock }))(lockMaterials()),
  };
  for (const [k, v] of Object.entries(m)) v.name = k;
  return m;
}

const DEPTH = 0.04;
const HINGE_INSET = 0.05;

/** One door leaf's parts in its own frame: the hinge's axis up the y axis through the origin, the leaf running `dir` (+1 or -1) along z, its face towards +x. */
function buildLeaf(m: ContainerMaterials, dir: number, { hasp }: { hasp: boolean }): Parts {
  const p = new Parts();
  const w = CONTAINER.width / 2 - HINGE_INSET - 0.01;
  const y0 = CONTAINER.lift + 0.21;
  const y1 = y0 + LEAF_HEIGHT;
  const h = LEAF_HEIGHT;
  const px = -0.03 - DEPTH; // the sheet's trough plane, so its crests stand at x = -0.03
  const sheet = corrugatedGeometry(w, h, { crest: dir > 0 ? -1 : 1, steps: 1 });
  sheet.rotateY(dir > 0 ? -Math.PI / 2 : Math.PI / 2);
  p.add(m.leaf, sheet, px, y0, 0);
  // The frame round the leaf, standing a little proud of the sheet (each bar from `back` to `front` in x, every one different so none shares a plane
  // with the sheet's crests or each other).
  const zc = (u: number) => dir * u; // a distance along the leaf, in z
  const bar = (mat: THREE.Material, back: number, front: number, w: number, hh: number, y: number, u: number) => p.box(mat, front - back, hh, w, (back + front) / 2, y, zc(u));
  bar(m.frame, -0.056, 0.012, 0.07, h - 0.04, y0 + h / 2, 0.025);
  bar(m.frame, -0.05, 0.006, 0.057, h - 0.04, y0 + h / 2, w - 0.0345);
  bar(m.frame, -0.062, 0.018, w - 0.02, 0.07, y0 + 0.023, w / 2);
  bar(m.frame, -0.047, 0.024, w - 0.02, 0.07, y1 - 0.023, w / 2);
  // Two locking bars with their guides, cams top and bottom, and a handle on each folding into a keeper.
  for (const [i, u] of [0.22, 0.85].entries()) {
    const bx = 0.015;
    p.rod(m.bar, [bx, y0 - 0.02, zc(u)], [bx, y1 + 0.02, zc(u)], 0.017);
    for (const y of [y0 + 0.4, y0 + 1.1, y1 - 0.4]) bar(m.dark, -0.052, 0.027, 0.06, 0.06, y, u);
    for (const y of [y0 - 0.01, y1 + 0.01]) p.box(m.bar, 0.07, 0.045, 0.11, bx, y, zc(u));
    const hy = y0 + 0.95 + i * 0.25;
    const out = i === 0 ? dir : -dir; // the first handle folds away from the hinge, the second towards it
    const end = zc(u) + out * 0.34;
    p.rod(m.bar, [bx, hy, zc(u)], [bx + 0.05, hy, zc(u) + out * 0.05], 0.014);
    p.rod(m.bar, [bx + 0.05, hy, zc(u) + out * 0.05], [bx + 0.05, hy, end], 0.014);
    p.box(m.dark, 0.04, 0.04, 0.05, bx + 0.05, hy, end + out * 0.01); // its grip
    p.box(m.dark, 0.066, 0.08, 0.06, -0.0165, hy, end + out * 0.01); // the keeper it folds into
    if (hasp && i === 1) {
      // A hasp on the keeper and a padlock through it.
      p.box(m.rust, 0.012, 0.16, 0.07, 0.036, hy - 0.04, end + out * 0.01);
      p.box(m.bar, 0.03, 0.075, 0.06, 0.05, hy - 0.16, end + out * 0.01);
      p.add(m.bar, new THREE.TorusGeometry(0.025, 0.007, 5, 10, Math.PI), 0.05, hy - 0.12, end + out * 0.01, 0, Math.PI / 2, 0);
    }
  }
  // The hinge: three knuckles on the axis, each with a strap to the leaf.
  p.rod(m.bar, [0, y0 + 0.05, 0], [0, y1 - 0.05, 0], 0.013);
  for (const y of [y0 + 0.25, y0 + h / 2, y1 - 0.25]) {
    p.rod(m.dark, [0, y - 0.08, 0], [0, y + 0.08, 0], 0.032);
    p.box(m.dark, 0.032, 0.12, 0.13, -0.034, y, zc(0.075));
  }
  return p;
}

/**
 * The container: `{ group, boxes }`. `boxes` are its colliders in its own frame ([x, y, z, half x, half y, half z]).
 * `random` deals the dents' places.
 */
export function buildContainer(m: ContainerMaterials, random: () => number = Math.random): { group: THREE.Group, boxes: number[][], nearSide: number, leaves: number[] } {
  const { length: L, width: W, height: H, lift } = CONTAINER;
  const top = lift + H;
  const p = new Parts();
  // Sleepers it stands on (sunk into the ground below).
  for (const x of [-2.3, 0, 2.3]) p.box(m.wood, 0.24, 0.55, W + 0.3, x, lift - 0.27, 0, 0, 0.6);
  // The frame: bottom side rails, top side rails (both between the posts), the end sills and headers, and the corner posts with their castings.
  for (const s of [-1, 1]) {
    p.box(m.frame, L - 0.28, 0.16, 0.12, 0, lift + 0.08, s * (W / 2 - 0.06), 0, 1.2);
    p.box(m.frame, L - 0.28, 0.12, 0.12, 0, top - 0.06, s * (W / 2 - 0.06), 0, 1.2);
    for (const e of [-1, 1]) {
      p.box(m.frame, 0.14, H, 0.14, e * (L / 2 - 0.07), lift + H / 2, s * (W / 2 - 0.07), 0, 1.2);
      for (const y of [lift + 0.08, top - 0.08]) {
        p.box(m.frame, 0.2, 0.18, 0.2, e * (L / 2 - 0.09), y, s * (W / 2 - 0.09)); // a corner casting, standing a centimetre proud of the post
        p.box(m.dark, 0.234, 0.07, 0.09, e * (L / 2 - 0.1), y, s * (W / 2 - 0.09)); // its slot
      }
    }
  }
  for (const e of [-1, 1]) {
    p.box(m.frame, 0.14, 0.16, W - 0.28, e * (L / 2 - 0.07), lift + 0.08, 0, 0, 1.2);
    p.box(m.frame, 0.14, 0.2, W - 0.28, e * (L / 2 - 0.07), top - 0.1, 0, 0, 1.2);
  }
  // Cross members under the floor, then the floor itself.
  for (let i = 0; i < 9; i++) p.box(m.dark, 0.1, 0.1, W - 0.2, -L / 2 + 0.5 + i * 0.64, lift + 0.11, 0);
  p.box(m.wood, L - 0.2, 0.05, W - 0.2, 0, lift + 0.185, 0, 0, 1.2);
  // The roof sheet with its pressed ribs, and a rusty patch.
  p.box(m.frame, L - 0.2, 0.04, W - 0.2, 0, top - 0.03, 0, 0, 1.2);
  for (let i = 0; i < 7; i++) p.box(m.frame, 0.12, 0.025, W - 0.36, -L / 2 + 0.55 + i * 0.83, top - 0.0, 0, 0, 1.2);
  p.box(m.rust, 0.9, 0.012, 0.8, 0.7, top - 0.004, 0.3, 0, 1.2);
  // The corrugated walls: both sides (the near one dented), and the blind end.
  const wallH = WALL_HEIGHT;
  const yb = lift + 0.15;
  const side = L - 0.28 + 0.02;
  const nearSide = random() < 0.5 ? 1 : -1;
  for (const s of [-1, 1]) {
    const geo = corrugatedGeometry(side, wallH, { crest: s, steps: s === nearSide ? 14 : 1 });
    if (s === nearSide) {
      dentGeometry(geo, side * (0.2 + random() * 0.15), wallH * 0.5, 0.7, 0.05, -s);
      dentGeometry(geo, side * (0.75 + random() * 0.1), wallH * 0.12, 0.55, 0.07, -s);
    }
    geo.translate(-side / 2, yb, s * (W / 2 - 0.015) - s * DEPTH);
    p.add(m.wall, geo, 0, 0, 0);
  }
  const endH = wallH;
  const blind = corrugatedGeometry(W - 0.28 + 0.02, endH, { crest: 1 });
  blind.rotateY(-Math.PI / 2);
  blind.translate(-L / 2 + 0.015 + DEPTH, yb, -(W - 0.28 + 0.02) / 2);
  p.add(m.wall, blind, 0, 0, 0);
  // The stencilled code on the near side and the end; the approval plate by the doors.
  const stencil = (w: number, h: number, x: number, y: number, z: number, ry: number) => p.add(m.stencil, new THREE.PlaneGeometry(w, h), x, y, z, 0, ry, 0);
  stencil(1.5, 0.375, -1.6, top - 0.35, nearSide * (W / 2 - 0.015 + 0.004), nearSide > 0 ? 0 : Math.PI);
  stencil(1.5, 0.375, -1.6, top - 0.35, -nearSide * (W / 2 - 0.015 + 0.004), nearSide > 0 ? Math.PI : 0);
  stencil(1.1, 0.275, -L / 2 + 0.015 - 0.004, top - 0.5, 0.0, -Math.PI / 2);
  // The leaves hang on pins at each post, both shut (#1003), the one with the hasp padlocked; the keepers on the header are where the cams lock, and
  // the approval plate is by it.
  const leaves = [
    { dir: -1, z: W / 2 - HINGE_INSET, open: 0, hasp: false },
    { dir: 1, z: -(W / 2 - HINGE_INSET), open: 0, hasp: true },
  ];
  for (const l of leaves) p.merge(buildLeaf(m, l.dir, { hasp: l.hasp }), placement(L / 2 + 0.01, 0, l.z, l.open));
  // A chain round the two inner locking bars, just under their handles, and a padlock through it: someone has made sure it stays shut (#1003).
  const inner = W / 2 - HINGE_INSET - 0.85; // each leaf's inner bar, this far either side of the middle
  const chain = new Parts();
  addChainAndLock(chain, { chain: m.chain, lock: m.lock, dark: m.dark }, CONTAINER.lift + 0.21 + 1.17, 2 * inner);
  p.merge(chain, placement(L / 2 + 0.035, 0, 0, Math.PI / 2));
  for (const z of [W / 2 - HINGE_INSET - 0.22, W / 2 - HINGE_INSET - 0.85, -(W / 2 - HINGE_INSET - 0.22), -(W / 2 - HINGE_INSET - 0.85)]) p.box(m.dark, 0.06, 0.05, 0.12, L / 2 + 0.01, top - 0.11, z);
  p.add(m.plate, new THREE.PlaneGeometry(0.3, 0.15), L / 2 + 0.036, lift + 0.9, -(W / 2 - HINGE_INSET - 0.5), 0, Math.PI / 2, 0);
  const group = p.build();
  group.name = 'container';
  const boxes = [[0, lift + H / 2 - 0.05, 0, L / 2, H / 2 + 0.05, W / 2]];
  return { group, boxes, nearSide, leaves: leaves.map((l) => l.open) };
}
