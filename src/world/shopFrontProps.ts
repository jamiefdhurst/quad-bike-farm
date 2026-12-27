// The front of Pargeter's Stores drawn (#1544), where shopFront.ts has it: the post office's sign on its iron bracket and its panel on the name board, the vegetable stand, the coal
// and the netted logs, the bike rack, the newspaper board and the litter bin. The timber and the iron are the street's own, so only the signs and the goods
// are a material each.

import * as THREE from 'three';
import { stream } from '../core/random.ts';
import { boltGeometry } from './kits/fixings.ts';
import { addPallet, sawnTimber, PALLET } from './kits/timber.ts';
import { Parts } from './parts.ts';
import { BOARD_FACE, HANGING_FACE, officeOutline, type OfficeFace } from './postOfficeFace.ts';
import { BIN, HOOP, NEWS_BOARD, OFFICE_BOARD, OFFICE_SIGN, PRODUCE, STAND, shopFrontThings, type Produce, type ShopThing } from './shopFront.ts';
import { GOODS, GOODS_SHEET, SIGNS, SIGN_SHEET, onSheet, ticketPatch, type Patch } from './shopFrontTextures.ts';
import { frameWorld } from './buildingFrame.ts';
import { TERRACE_LIFT, type VillageShape } from './village.ts';
import type { FixedBox } from './buildContext.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import type { VillageMaterials } from './villageMaterials.ts';
import type { Random } from '../core/saveData.ts';

/** What this reads of the village's context (villageBuildings.ts `VillageContext`). */
export interface ShopFrontContext {
  M: VillageMaterials;
  heights: Pick<TerrainHeight, 'heightAt'>;
  root: THREE.Object3D;
  groups: THREE.Object3D[];
  fixedBox: FixedBox;
}

/** The two materials of its own: the signs' and the goods', the goods' tinted by their vertices. */
export interface ShopFrontSheets { signs: THREE.Material; goods: THREE.Material }

type Rgb = readonly [number, number, number];
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** m: how far a foot goes into what it stands on. */
const SUNK = 0.012;

const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => {
  const m = new THREE.Mesh(geo, material);
  g.add(m);
  return m;
};

/** A round bar of radius `r` from `a` to `b`. */
function bar(a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 6, ends = false): THREE.BufferGeometry {
  const way = b.clone().sub(a);
  return new THREE.CylinderGeometry(r, r, way.length(), sides, 1, !ends).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** `geo` with its uv put on `patch` of the goods' sheet, and its vertices tinted by `tint`, which is given each one's place. */
function onGoods(geo: THREE.BufferGeometry, patch: Patch, tint: Rgb | ((x: number, y: number, z: number) => Rgb) = [1, 1, 1]): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  const pos = geo.getAttribute('position');
  const colour = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, ...onSheet(patch, GOODS_SHEET, Math.min(1, Math.max(0, uv.getX(i))), Math.min(1, Math.max(0, uv.getY(i)))));
    colour.set(typeof tint === 'function' ? tint(pos.getX(i), pos.getY(i), pos.getZ(i)) : tint, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return geo;
}

/** The linear colour of a hex one, for a vertex. */
const rgb = (hex: number, k = 1): Rgb => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
const mix = (a: Rgb, b: Rgb, t: number): Rgb => { const k = Math.min(1, Math.max(0, t)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };

// The post office's signs --------------------------------------------------------------------------------------------------------------------------------------------------

/** A panel's face, cut to its outline and facing +z, on its patch of the signs' sheet. */
function officeFace(face: OfficeFace, patch: Patch): THREE.BufferGeometry {
  const geo = new THREE.ShapeGeometry(new THREE.Shape(officeOutline(face).map(([x, y]) => new THREE.Vector2(x, y))));
  const [pos, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')];
  for (let i = 0; i < pos.count; i++) uv.setXY(i, ...onSheet(patch, SIGN_SHEET, pos.getX(i) / face.w + 0.5, pos.getY(i) / face.h + 0.5));
  return geo;
}

/** A panel's body, `thick` through about z = 0. */
const officeBody = (face: OfficeFace, thick: number, over = 0): THREE.BufferGeometry =>
  new THREE.ExtrudeGeometry(new THREE.Shape(officeOutline(face, -over).map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2);

/** A flat scroll of wrought bar in the plane of y and z: from `from` curling in on itself about (`cy`, `cz`). */
function scroll(cy: number, cz: number, r: number, start: number, turns: number): THREE.BufferGeometry {
  const n = 13;
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const a = start + turns * 2 * Math.PI * t;
    return V(0, cy + Math.sin(a) * r * (1 - 0.72 * t), cz + Math.cos(a) * r * (1 - 0.72 * t));
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, 0.008, 4);
}

/** The sign over the street: a wrought iron bracket bolted to the wall, its arm tied back to the top of its plate with a scroll in the angle, and the red panel hung from the arm by two eyes. */
function officeSign(g: THREE.Object3D, M: VillageMaterials, signs: THREE.Material, x: number, wall: number): void {
  const { arm, long, out, top, thick } = OFFICE_SIGN;
  const at = (geo: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => put(g, geo.translate(x, 0, wall), material);
  const plate = { low: arm - 0.12, high: arm + 0.31 };
  at(new THREE.BoxGeometry(0.06, plate.high - plate.low, 0.016).translate(0, (plate.high + plate.low) / 2, 0.005), M.iron);
  for (const y of [plate.low + 0.05, plate.high - 0.05]) at(boltGeometry({ size: 0.024, washer: false }).rotateX(Math.PI / 2).translate(0, y, 0.012), M.iron);
  at(new THREE.BoxGeometry(0.026, 0.026, long).translate(0, arm, long / 2 + 0.004), M.iron);
  at(new THREE.SphereGeometry(0.028, 6, 5).translate(0, arm, long + 0.02), M.iron);
  at(bar(V(0, plate.high - 0.09, 0.006), V(0, arm + 0.005, long - 0.1), 0.0095), M.iron); // the tie
  at(scroll(arm + 0.127, 0.16, 0.115, -Math.PI / 2, 1.25), M.iron);
  at(scroll(arm + 0.083, 0.42, 0.072, -Math.PI / 2, -1.25), M.iron);
  const middle = top - HANGING_FACE.h / 2;
  // Iron round the panel's edge, the panel in it, and a face each side, the right way round on both.
  at(officeBody(HANGING_FACE, thick, 0.012).rotateY(Math.PI / 2).translate(0, middle, out), M.iron);
  for (const s of [-1, 1]) at(officeFace(HANGING_FACE, SIGNS.hanging).rotateY((s * Math.PI) / 2).translate(s * (thick / 2 + 0.004), middle, out), signs);
  for (const dz of [-0.2, 0.2]) {
    const lug = top - HANGING_FACE.rise * (dz / (HANGING_FACE.w / 2)) ** 2;
    at(bar(V(0, lug - 0.01, out + dz), V(0, arm - 0.01, out + dz), 0.007, 6), M.iron);
    at(new THREE.TorusGeometry(0.018, 0.006, 3, 7).rotateY(Math.PI / 2).translate(0, (lug + arm) / 2, out + dz), M.iron);
  }
}

/** A post office panel on a wall or a board whose face is at `z`, `proud` of it, at `scale` its size. */
export function officePanel(g: THREE.Object3D, M: VillageMaterials, signs: THREE.Material, x: number, y: number, z: number, proud: number, scale = 1): void {
  const deep = proud + 0.01;
  put(g, officeBody(BOARD_FACE, deep, 0.01).scale(scale, scale, 1).translate(x, y, z + proud - deep / 2), M.iron);
  put(g, officeFace(BOARD_FACE, SIGNS.board).scale(scale, scale, 1).translate(x, y, z + proud + 0.004), signs);
}

// The vegetable stand -------------------------------------------------------------------------------------------------------------------------------------------------------

/** A slatted crate into `g`, its floor at y = 0 about (x, 0), each board from its own part of the sheet's wood. */
function crate(g: THREE.Object3D, goods: THREE.Material, random: Random, x: number): void {
  const { w, d, h } = STAND.crate;
  const board = (bw: number, bh: number, bd: number, bx: number, by: number, bz: number): void => {
    const geo = new THREE.BoxGeometry(bw, bh, bd).translate(bx, by, bz);
    const uv = geo.getAttribute('uv');
    const [from, along] = [random(), random() * 0.3];
    const upright = bh > Math.max(bw, bd); // the grain runs up a corner post
    for (let i = 0; i < uv.count; i++) { const [u, v] = [uv.getX(i), uv.getY(i)]; uv.setXY(i, along + (upright ? v * 0.25 : u * 0.65), from * 0.7 + (upright ? u * 0.1 : v * 0.3)); }
    const k = 0.72 + random() * 0.3;
    put(g, onGoods(geo, GOODS.wood, [k, k, k]), goods);
  };
  for (const y of [0.034, 0.112]) {
    for (const s of [-1, 1]) {
      if (s > 0 || y > 0.1) board(w, 0.062, 0.009, x, y, s * (d / 2 - 0.0045)); // but its low back board, which nobody sees
      board(0.009, 0.058, d - 0.016, x + s * (w / 2 - 0.012), y, 0);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) board(0.024, h, 0.02, x + sx * (w / 2 - 0.03), h / 2 + 0.002, sz * (d / 2 - 0.018));
}

/** A round thing: a ball `r` across its half, squashed or drawn out by `s` and turned any way, tinted by height from `low` to `high`. */
function ball(r: number, s: readonly [number, number, number], detail: readonly [number, number], low: Rgb, high: Rgb, turn: THREE.Euler): THREE.BufferGeometry {
  const geo = onGoods(new THREE.SphereGeometry(r, ...detail), GOODS.skin, (_x, y) => mix(low, high, (y / r + 1) / 2));
  return geo.scale(...s).applyQuaternion(new THREE.Quaternion().setFromEuler(turn));
}

/** Places over a crate's floor in rows `nx` by `nz`, every other row set over by half, each a little out of line: how a pile settles. */
function* places(random: Random, nx: number, nz: number, jitter = 0.12): Generator<{ x: number, z: number, row: number }> {
  const [w, d] = [STAND.crate.w - 0.075, STAND.crate.d - 0.07];
  for (let j = 0; j < nz; j++) {
    const n = nx - (j % 2);
    for (let i = 0; i < n; i++) yield { x: ((i + 0.5) / n - 0.5) * w + (random() - 0.5) * jitter * (w / n), z: ((j + 0.5) / nz - 0.5) * d + (random() - 0.5) * jitter * (d / nz), row: j };
  }
}

const any = (random: Random, most = Math.PI): THREE.Euler => new THREE.Euler((random() - 0.5) * most, random() * 6.3, (random() - 0.5) * most);
const tone = (random: Random): number => 0.82 + random() * 0.3;

/** A round of balls of one kind, its layer's middle at `y`. */
function balls(
  random: Random, y: number, { r, nx, nz, s = [1, 1, 1], detail = [6, 4], low, high, odd = 0.06, lie = Math.PI }: {
    r: number, nx: number, nz: number, s?: readonly [number, number, number], detail?: readonly [number, number], low: number, high: number, odd?: number, lie?: number,
  },
): THREE.BufferGeometry[] {
  return [...places(random, nx, nz)].map(({ x, z }) => {
    const k = tone(random);
    const size = r * (1 - odd + random() * 2 * odd);
    return ball(size, s, detail, rgb(low, k), rgb(high, k), any(random, lie)).translate(x, y + (random() - 0.5) * 0.012, z);
  });
}

/** What fills a crate, over its floor at y = 0: a layer you see of it over a bed of the same in shadow, which shows between the slats. */
const FILL: Record<Produce, (random: Random) => { bed: number, pieces: THREE.BufferGeometry[] }> = {
  apples: (r) => ({ bed: 0x9c2c22, pieces: balls(r, 0.121, { r: 0.044, nx: 6, nz: 3, s: [1, 0.88, 1], low: 0x8fa03a, high: 0xb02a22, lie: 1.6 }) }),
  tomatoes: (r) => ({ bed: 0xb02616, pieces: balls(r, 0.117, { r: 0.043, nx: 6, nz: 3, s: [1, 0.8, 1], low: 0xc83418, high: 0xd42a18, lie: 1 }) }),
  satsumas: (r) => ({ bed: 0xc87018, pieces: balls(r, 0.118, { r: 0.0445, nx: 6, nz: 3, s: [1, 0.78, 1], low: 0xe0801c, high: 0xee8a1e, lie: 1 }) }),
  onions: (r) => ({ bed: 0xa8763a, pieces: balls(r, 0.125, { r: 0.0455, nx: 6, nz: 3, s: [1, 1.14, 1], low: 0xd8b070, high: 0xb8742c }) }),
  potatoes: (r) => ({ bed: 0x947248, pieces: balls(r, 0.118, { r: 0.043, nx: 6, nz: 3, s: [0.92, 0.84, 1.36], low: 0xb08c56, high: 0xc09a62, odd: 0.16 }) }),
  swedes: (r) => ({ bed: 0x6a4a50, pieces: balls(r, 0.125, { r: 0.068, nx: 4, nz: 2, s: [1, 0.94, 1], detail: [8, 5], low: 0xd8b878, high: 0x6a3a58, lie: 0.9 }) }),
  carrots: (r) => ({
    bed: 0xb8581a,
    pieces: Array.from({ length: 22 }, (_, i) => {
      const long = 0.17 + r() * 0.05;
      const k = tone(r);
      const geo = onGoods(new THREE.CylinderGeometry(0.0195, 0.005, long, 5, 1), GOODS.skin, (_x, y) => (y > 0 ? rgb(0xd8641a, k) : rgb(0xe07a28, k)));
      const row = i % 2;
      return geo.rotateX(Math.PI / 2 + (r() - 0.5) * 0.2).rotateY((row ? Math.PI : 0) + (r() - 0.5) * 0.3).translate((Math.floor(i / 2) / 10 - 0.5) * 0.47, 0.11 + r() * 0.008, (row ? -1 : 1) * 0.078);
    }),
  }),
  leeks: (r) => ({
    bed: 0x6a7c50,
    pieces: Array.from({ length: 11 }, (_, i) => {
      // White at the root, green up to its flags, which are pressed flat and spread.
      const geo = onGoods(new THREE.CylinderGeometry(0.021, 0.018, 0.33, 5, 2), GOODS.skin, (_x, y) => mix(rgb(0xf0eedc), rgb(0x3f6a30, tone(r)), (y + 0.05) / 0.14));
      const pos = geo.getAttribute('position');
      for (let k = 0; k < pos.count; k++) {
        const t = Math.max(0, pos.getY(k) / 0.165);
        pos.setX(k, pos.getX(k) * (1 + 0.75 * t * t));
        pos.setZ(k, pos.getZ(k) * (1 - 0.7 * t * t));
      }
      geo.computeVertexNormals();
      return geo.rotateX(-Math.PI / 2 + (r() - 0.5) * 0.06).rotateY((r() - 0.5) * 0.12).translate((i / 10 - 0.5) * 0.46, 0.108 + (i % 2) * 0.006, (r() - 0.5) * 0.012);
    }),
  }),
  cabbages: (r) => ({
    bed: 0x4a6a34,
    pieces: [...places(r, 3, 2, 0.05)].flatMap(({ x, z }) => {
      const k = tone(r);
      const turn = r() * 6.3;
      const heart = ball(0.08, [1, 1.02, 1], [8, 5], rgb(0x7fa050, k), rgb(0xb2c878, k), new THREE.Euler());
      const leaves = Array.from({ length: 4 }, (_, i) => {
        // An outer leaf wrapped close round the heart, every other one up over its crown, its ragged edge lying on it.
        const geo = onGoods(new THREE.SphereGeometry(0.083, 4, 3, 0, 1.75, i % 2 ? 0.42 : 0.9, i % 2 ? 1.48 : 1), GOODS.skin, (_x, y) => mix(rgb(0x4d7a3c, k), rgb(0x8fae62, k), (y + 0.03) / 0.09));
        const pos = geo.getAttribute('position');
        for (let q = 0; q < pos.count; q++) if (pos.getY(q) > 0.05) { const f = 0.97 + ((q * 7) % 5) * 0.015; pos.setX(q, pos.getX(q) * f); pos.setZ(q, pos.getZ(q) * f); }
        geo.computeVertexNormals();
        return geo.rotateY((i * Math.PI) / 2 + r() * 0.3);
      });
      return [heart, ...leaves].map((geo) => geo.rotateY(turn).translate(x, 0.115, z));
    }),
  }),
};

/** The stand: three slatted shelves in steps, each on a sloping rail at its ends and posts to the ground at the ends and the middle, a lip along the front of it, and three crates of something on each, ticketed. */
function vegetableStand(g: THREE.Object3D, M: VillageMaterials, goods: THREE.Material, at: (x: number, z: number) => number, z0: number): void {
  const random = stream(1544, 'produce');
  const { long, tiers, tilt, crate: C } = STAND;
  const reach = 0.165; // from a shelf's middle to its posts
  const wood = (geo: THREE.BufferGeometry): THREE.Mesh => put(g, geo, M.weathered);
  /** How high the underside of a shelf's rail is at `z` out from the wall. */
  const under = (t: { out: number, y: number }, z: number): number => t.y - 0.062 - (z - t.out) * Math.tan(tilt);
  const posts = [tiers[0].out - reach, ...tiers.map((t) => t.out + reach)];
  for (const sx of [-1, 0, 1]) {
    const x = sx * (long / 2 - 0.045);
    posts.forEach((z, i) => {
      const top = i ? Math.max(under(tiers[i - 1], z), i < tiers.length ? under(tiers[i], z) : 0) : under(tiers[0], z);
      const low = at(x, z0 + z) - SUNK;
      wood(sawnTimber(0.045, top + 0.03 - low, 0.045, 0.6).translate(x, (top + 0.03 + low) / 2, z));
    });
    // A rail along the feet ties them, clear of the ground.
    if (sx) wood(sawnTimber(0.03, 0.05, posts[3] - posts[0], 0.6).translate(x + 0.02, 0.1, (posts[0] + posts[3]) / 2));
  }
  tiers.forEach((t, row) => {
    const shelf = new THREE.Group();
    shelf.position.set(0, t.y, t.out);
    shelf.rotation.x = tilt;
    g.add(shelf);
    for (const sx of [-1, 1]) put(shelf, sawnTimber(0.032, 0.05, C.d + 0.02, 0.6).translate(sx * (long / 2 - 0.045) - sx * 0.004, -0.044, 0), M.weathered);
    for (const dz of [-0.15, -0.05, 0.05, 0.15]) put(shelf, sawnTimber(long, 0.02, 0.066, 0.6).translate(0, -0.011, dz), M.weathered);
    put(shelf, sawnTimber(long + 0.01, 0.075, 0.018, 0.6).translate(0, 0.004, C.d / 2 + 0.0095), M.weathered); // the lip the crates rest against
    PRODUCE[row].forEach((what, i) => {
      const x = (i - 1) * C.pitch;
      const box = new THREE.Group();
      shelf.add(box);
      crate(box, goods, random, x);
      const { bed, pieces } = FILL[what](random);
      put(box, onGoods(new THREE.BoxGeometry(C.w - 0.04, 0.09, C.d - 0.022).translate(x, 0.053, 0), GOODS.pile, rgb(bed)), goods);
      for (const piece of pieces) put(box, piece.translate(x, 0, 0), goods);
      // Its ticket, clipped to the crate's front.
      put(box, onGoods(new THREE.PlaneGeometry(0.15, 0.0735).rotateX(-0.12).translate(x + (i - 1) * 0.02, 0.118, C.d / 2 + 0.0065), ticketPatch(row * 3 + i)), goods);
    });
  });
}

// Coal and logs ---------------------------------------------------------------------------------------------------------------------------------------------------------------

/** A sack lying on its back, filled: `w` across, `l` long and `t` thick about its middle, pinched along its two ends, its face up; one under others is plainer, unless it is `seen`. */
function sack(random: Random, w: number, l: number, t: number, seen: boolean): THREE.BufferGeometry {
  const geo = seen ? new THREE.BoxGeometry(w, t, l, 4, 1, 5) : new THREE.BoxGeometry(w, t, l, 2, 1, 3);
  const [pos, normal, uv] = [geo.getAttribute('position'), geo.getAttribute('normal'), geo.getAttribute('uv')];
  const dent = Array.from({ length: 6 }, () => (random() - 0.5) * 0.02);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const seam = Math.abs(pos.getZ(i)) > l / 2 - 1e-6;
    const z = seam || Math.abs(pos.getZ(i)) < l / 8 ? pos.getZ(i) : Math.sign(pos.getZ(i)) * l * 0.39; // full nearly to its ends, then drawn in
    const [a, b] = [Math.abs(x) / (w / 2), Math.abs(z) / (l / 2)];
    const full = seam ? 0.09 : 0.78 + 0.22 * Math.sqrt(Math.max(0, 1 - a ** 4)); // settled on the one below right to its sides, and sealed flat at its two ends
    if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, x / w + 0.5, 0.5 - z / l);
    else uv.setXY(i, 0.04, 0.5 - z / l); // the plain edge of it
    pos.setY(i, Math.sign(pos.getY(i)) * (t / 2) * full + dent[(Math.round(x * 20) + Math.round(z * 9) + 60) % 6] * full);
    pos.setX(i, x * (1 - 0.05 * b ** 4));
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return onGoods(geo, GOODS.coal);
}

/** Bags of house coal on a pallet, two abreast and four deep, laid a little anyhow, the top pair's faces to the street. */
function coalStack(g: THREE.Object3D, goods: THREE.Material, floor: number): void {
  const random = stream(1544, 'coal');
  for (let layer = 0; layer < 4; layer++) {
    for (const s of [-1, 1]) {
      if (layer === 3 && s > 0) continue; // one has been sold
      put(g, sack(random, 0.52, 0.8, 0.135, layer > 1).rotateY((random() - 0.5) * 0.09).translate(s * 0.272 + (random() - 0.5) * 0.02, floor + 0.056 + layer * 0.112, (random() - 0.5) * 0.04), goods);
    }
  }
}

/** Where on the net's picture a point of it is: by its place across the ends, or round and along the sides. */
const onNet = (flat: boolean, u: number, v: number, x: number, y: number): [number, number] => (flat ? [x, y] : [u, v * 0.42]);

/** A net of split logs lying with their sawn ends out: `w` by `h` by `l`, the net knotted at a corner; one `hidden` behind the rest and under another has only its two outer logs. */
function logNet(random: Random, w: number, h: number, l: number, hidden: boolean): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const r = h / 4.25;
  for (const [i, [x, y]] of [[-0.31, -0.24], [0, -0.26], [0.31, -0.23], [-0.17, 0.2], [0.16, 0.22]].entries()) {
    if (hidden && i % 2) continue;
    const long = l * (0.86 + random() * 0.08);
    const geo = new THREE.CylinderGeometry(r * (0.94 + random() * 0.16), r * (0.92 + random() * 0.16), long, 7, 1);
    const ends = geo.groups[1].start; // its two caps come after its side
    const index = geo.getIndex();
    const cap = new Set<number>();
    if (index) for (let k = ends; k < index.count; k++) cap.add(index.getX(k));
    const [pos, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')];
    const colour = new Float32Array(pos.count * 3);
    const k = 0.8 + random() * 0.35;
    const [p, q] = [random() * 6.3, random() * 6.3];
    for (let v = 0; v < pos.count; v++) {
      const a = Math.atan2(pos.getX(v), pos.getZ(v));
      const out = 1 + 0.09 * Math.sin(2 * a + p) + 0.06 * Math.sin(3 * a + q); // no log is round
      pos.setXYZ(v, pos.getX(v) * out, pos.getY(v), pos.getZ(v) * out);
      uv.setXY(v, ...onSheet(cap.has(v) ? GOODS.end : GOODS.bark, GOODS_SHEET, uv.getX(v), uv.getY(v)));
      colour.set([k, k, k], v * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    out.push(geo.rotateY(random() * 6.3).rotateX(Math.PI / 2).translate(x * w, y * h + (i > 2 ? 0.012 : 0), (random() - 0.5) * 0.02));
  }
  // The net: round the logs from behind them to before them, and drawn flat over their sawn ends to a knot at the top corner.
  const around = 8;
  const square = (c: number): number => Math.sign(c) * Math.abs(c) ** 0.62;
  const edge = (u: number): [number, number] => [square(Math.cos(u * 2 * Math.PI)) * (w / 2), square(Math.sin(u * 2 * Math.PI)) * (h / 2)];
  /** A sheet of net from ring to ring, each how far along the logs, how wide of the whole and where its uv runs. */
  const wrap = (rings: ReadonlyArray<readonly [number, number]>, flat: boolean): THREE.BufferGeometry => {
    const geo = new THREE.PlaneGeometry(1, 1, around, rings.length - 1);
    const [pos, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')];
    for (let i = 0; i < pos.count; i++) {
      const [u, v] = [uv.getX(i), uv.getY(i)];
      const [z, k] = rings[Math.round(v * (rings.length - 1))];
      const [x, y] = edge(u);
      pos.setXYZ(i, x * k, y * k, z * l);
      uv.setXY(i, ...onNet(flat, u, v, (x * k) / w + 0.5, (y * k) / w + 0.5));
    }
    geo.computeVertexNormals();
    return onGoods(geo, GOODS.net);
  };
  out.push(wrap([[-0.48, 0.86], [0, 1.03], [0.47, 0.99]], false), wrap([[0.47, 0.99], [0.492, 0.02]], true));
  out.push(onGoods(new THREE.ConeGeometry(0.022, 0.07, 5, 1, true).rotateX(-2.3).translate(w * 0.36, h * 0.4, l * 0.5), GOODS.skin, rgb(0xe07a2a)));
  return out;
}

/** Netted logs on a pallet, two abreast, two deep and two high. */
function logStack(g: THREE.Object3D, goods: THREE.Material, floor: number): void {
  const random = stream(1544, 'logs');
  for (const y of [0, 1]) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        if (y && sz < 0 && sx < 0) continue; // the gap one came out of
        for (const geo of logNet(random, 0.54, 0.264, 0.42, !y && sz < 0)) put(g, geo.rotateY((random() - 0.5) * 0.02).translate(sx * 0.285, floor + 0.129 + y * 0.25, sz * 0.235 - 0.02), goods);
      }
    }
  }
}

/** A pallet on the paving `at` a thing's place, lying to its slope, and the height of its boards. */
function onPallet(g: THREE.Object3D, wood: THREE.Material, at: (x: number, z: number) => number, name: string): { bed: THREE.Group, floor: number } {
  const bed = new THREE.Group();
  const half = PALLET.width / 2 - 0.05;
  bed.position.y = (at(0, half) + at(0, -half)) / 2 - 0.004;
  bed.rotation.x = Math.atan2(at(0, -half) - at(0, half), 2 * half);
  g.add(bed);
  const parts = new Parts();
  addPallet(parts, wood, stream(1544, 'pallet', name), null, { sprung: false });
  for (const geo of parts.byMaterial.get(wood) ?? []) put(bed, geo, wood);
  return { bed, floor: PALLET.bearer.h + 2 * PALLET.board.t - 0.004 };
}

// The rack, the board and the bin --------------------------------------------------------------------------------------------------------------------------------------------

/** A bike hoop set in the paving, along z: one bent tube, painted black, with a flange bolted down round each foot. */
function bikeHoop(g: THREE.Object3D, steel: THREE.Material, at: (x: number, z: number) => number): void {
  const { long, h, r, round } = HOOP;
  const half = long / 2;
  const points: THREE.Vector3[] = [];
  const corner = (cz: number, from: number): void => { for (let i = 0; i <= 4; i++) { const a = from - (i / 4) * (Math.PI / 2); points.push(V(0, h - round + Math.sin(a) * round, cz + Math.cos(a) * round)); } };
  points.push(V(0, at(0, -half) - 0.03, -half));
  corner(-half + round, Math.PI);
  corner(half - round, Math.PI / 2);
  points.push(V(0, at(0, half) - 0.03, half));
  const path = new THREE.CurvePath<THREE.Vector3>();
  points.slice(1).forEach((p, i) => path.add(new THREE.LineCurve3(points[i], p)));
  // A ring of the tube at each point, so its bends are bends and its straights are one length.
  const sides = 6;
  const pos: number[] = [];
  const idx: number[] = [];
  points.forEach((p, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    const way = b.clone().sub(a).normalize();
    const side = V(1, 0, 0);
    const up = side.clone().cross(way);
    for (let k = 0; k < sides; k++) {
      const t = (k / sides) * 2 * Math.PI;
      const q = p.clone().addScaledVector(side, Math.cos(t) * r).addScaledVector(up, Math.sin(t) * r);
      pos.push(q.x, q.y, q.z);
      if (i) { const [m, n] = [(i - 1) * sides + k, (i - 1) * sides + ((k + 1) % sides)]; idx.push(m, m + sides, n, n, m + sides, n + sides); }
    }
  });
  const tube = new THREE.BufferGeometry();
  tube.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tube.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap((p) => Array.from({ length: sides }, (_, k) => [k / sides, (p.y + p.z) / 0.5]).flat()), 2));
  tube.setIndex(idx);
  tube.computeVertexNormals();
  put(g, tube, steel);
  for (const s of [-1, 1]) {
    const y = at(0, s * half);
    put(g, new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10).translate(0, y - 0.003, s * half), steel);
    for (const sx of [-1, 1]) put(g, boltGeometry({ size: 0.016, washer: false }).translate(sx * 0.043, y + 0.011, s * half), steel);
  }
}

/** The newspaper board: two leaves hinged at the top, each a tube frame round a steel sheet with the bill behind two wires, and a stay between them low down. */
function newsBoard(g: THREE.Object3D, M: VillageMaterials, goods: THREE.Material, at: (x: number, z: number) => number): void {
  const { w, h, lean } = NEWS_BOARD;
  const R = 0.012;
  const top = at(0, 0) + h * Math.cos(lean);
  for (const s of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(0, top, s * 0.014);
    leaf.rotation.set(-lean, s > 0 ? 0 : Math.PI, 0, 'YXZ');
    g.add(leaf);
    const x = w / 2 - R;
    const foot = (sx: number): number => { // how far down this leg goes to reach the paving
      let long = h;
      for (let k = 0; k < 3; k++) long = (top - at(s * sx * x, s * (0.014 + Math.sin(lean) * long)) + SUNK) / Math.cos(lean);
      return long;
    };
    for (const sx of [-1, 1]) {
      put(leaf, bar(V(sx * x, 0, 0), V(sx * x, -foot(sx), 0), R, 6, true), M.iron);
      put(leaf, new THREE.SphereGeometry(R * 1.2, 5, 3).rotateY(0.3).translate(sx * x, 0, 0), M.iron);
    }
    for (const y of [0, -0.8]) put(leaf, bar(V(-x, y, 0), V(x, y, 0), R, 6), M.iron);
    put(leaf, new THREE.BoxGeometry(w - 2 * R, 0.79, 0.004).translate(0, -0.4, -0.003), M.iron);
    put(leaf, onGoods(new THREE.PlaneGeometry(0.5, 0.75).translate(0, -0.402, 0.0025), GOODS.bill), goods);
  }
  const [low, out] = [top - 0.6 * Math.cos(lean), 0.014 + 0.6 * Math.sin(lean)];
  for (const sx of [-1, 1]) {
    put(g, bar(V(sx * (w / 2 - R), low, -out), V(sx * (w / 2 - R), low, out), 0.005, 5), M.iron);
    put(g, new THREE.CylinderGeometry(0.017, 0.017, 0.05, 8).rotateZ(Math.PI / 2).translate(sx * 0.18, top, 0), M.iron); // its hinges
  }
}

/** The litter bin: a cast body on a foot, two gold bands and its word, and a domed hood on four posts with the way in between them. */
function litterBin(g: THREE.Object3D, M: VillageMaterials, goods: THREE.Material, at: (x: number, z: number) => number): void {
  const { r, h } = BIN;
  const around = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2);
  const low = Math.min(...around.map((a) => at(Math.cos(a) * r, Math.sin(a) * r))) - SUNK;
  const body = h - 0.32;
  const lathe = (points: ReadonlyArray<readonly [number, number]>): THREE.BufferGeometry => {
    const geo = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 12);
    const [pos, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')];
    for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / h); // its rust at the foot, wherever on it a point is
    return onGoods(geo, GOODS.cast, [1.15, 1.15, 1.15]);
  };
  put(g, lathe([[r - 0.012, low], [r - 0.012, 0.05], [r - 0.036, 0.07], [r - 0.018, body - 0.03], [r, body - 0.02], [r, body + 0.012], [r - 0.03, body + 0.012], [r - 0.045, body - 0.12], [0.004, body - 0.14]]), goods);
  put(g, lathe([[0.004, body + 0.17], [r - 0.03, body + 0.17], [r + 0.004, body + 0.16], [r + 0.004, body + 0.19], [r - 0.03, body + 0.235], [r * 0.55, body + 0.29], [0.004, body + 0.31]]), goods);
  for (const a of around) put(g, new THREE.BoxGeometry(0.05, 0.19, 0.016).rotateY(Math.PI / 2 - a - Math.PI / 4).translate(Math.cos(a + Math.PI / 4) * (r - 0.02), body + 0.085, Math.sin(a + Math.PI / 4) * (r - 0.02)), M.iron);
  const ring = (y: number): number => r - 0.036 + (0.018 * (y - 0.07)) / (body - 0.1);
  for (const y of [0.17, body - 0.1]) put(g, new THREE.CylinderGeometry(ring(y + 0.009) + 0.003, ring(y - 0.009) + 0.003, 0.018, 12, 1, true).translate(0, y, 0), M.brass);
  const word = new THREE.CylinderGeometry(ring(0.46) + 0.003, ring(0.38) + 0.003, 0.08, 4, 1, true, -Math.PI / 3, (Math.PI * 2) / 3).translate(0, 0.42, 0);
  put(g, onGoods(word, GOODS.bin), goods);
}

// All of it --------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** One of the shop's things in `g`, whose floor is the paving at its middle, `at` being the paving round it and `out` how far its middle is from the wall. */
function shopFrontThing(g: THREE.Object3D, M: VillageMaterials, goods: THREE.Material, thing: ShopThing, at: (x: number, z: number) => number, out: number): void {
  if (thing.name === 'vegetable stand') {
    const from = new THREE.Group();
    from.position.z = -out;
    g.add(from);
    vegetableStand(from, M, goods, at, -out);
  } else if (thing.name === 'coal' || thing.name === 'logs') {
    const { bed, floor } = onPallet(g, M.weathered, at, thing.name);
    if (thing.name === 'coal') coalStack(bed, goods, floor);
    else logStack(bed, goods, floor);
  } else if (thing.name === 'bike rack') bikeHoop(g, M.iron, at);
  else if (thing.name === 'newspaper board') newsBoard(g, M, goods, at);
  else if (thing.name === 'litter bin') litterBin(g, M, goods, at);
  else throw new RangeError(`no ${thing.name} is drawn for the shop's front`);
}

/** The shop's front: its signs on the wall and what stands on the paving before it, each on the ground where it is. Last of the village, so all before it is made in the order it was. */
export function buildShopFront(ctx: ShopFrontContext & { S: VillageShape }, { signs, goods }: ShopFrontSheets): void {
  const { S, M } = ctx;
  const b = S.shop;
  if (!b) return;
  const floor = ctx.heights.heightAt(b.x, b.z);
  const group = (name: string, x: number, y: number, z: number): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    g.rotation.y = b.yaw;
    ctx.root.add(g);
    ctx.groups.push(g);
    return g;
  };
  const wall = group('shop-signs', b.x, floor, b.z);
  officeSign(wall, M, signs, OFFICE_SIGN.x, b.halfZ);
  officePanel(wall, M, signs, OFFICE_BOARD.x, OFFICE_BOARD.y, b.halfZ + 0.065, OFFICE_BOARD.proud);
  for (const t of shopFrontThings(b)) {
    const paving = (x: number, z: number): number => { const p = frameWorld(b, t.x + x, t.z + z); return ctx.heights.heightAt(p.x, p.z) + TERRACE_LIFT; };
    const p = frameWorld(b, t.x, t.z);
    const y = paving(0, 0);
    const g = group(`shop-${t.name.replaceAll(' ', '-')}`, p.x, y, p.z);
    shopFrontThing(g, M, goods, t, (x, z) => paving(x, z) - y, t.z - b.halfZ);
    const under = 0.25;
    ctx.fixedBox(p.x, y + (t.h - under) / 2, p.z, t.hx, (t.h + under) / 2, t.hz);
  }
}
