// The small farm's concrete and its farmhouse's front garden (#1513). The concrete is laid in bays between tarred joints right up to the barn's and the house's
// walls, painted once over the whole yard from its plan (laidYard.ts), with grass and docks along the foot of the yard's wall and in a few of the joints. The
// garden is a strip across the house's front behind a low drystone wall: flags along the house and down the path to a timber gate between stone posts, a
// patch of lawn either side and a bed of flowers under the wall. Where the walls, the posts and the gate stand is the placement list's (villagePlaces.ts).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldBox } from './outbuildingProps.ts';
import { drystoneWall } from './kits/walls.ts';
import { laidYardMaterial, TAR_SWATCH } from './kits/concrete.ts';
import { grassMaterial } from './kits/ground.ts';
import { gateCatchPieces, gateHookPieces, gateLeafPieces, gatePostPieces, type GateMaterials, type GatePiece } from './kits/gates.ts';
import { BEDDING_INSET, BEDDING_PAGE, weedMaterial, weedModel } from './kits/nature.ts';
import { flowerClump } from './villageKit.ts';
import { JOINT_UNDER, layYard, bayRects, jointRects, type LaidYard } from './laidYard.ts';
import { streamFor } from './propStreams.ts';
import { smallFarmGarden, smallFarmYardSpots, GARDEN_PIECE } from './villagePlaces.ts';
import type { VillageContext } from './villageBuildings.ts';
import type { VillageShape } from './village.ts';

type SmallFarm = NonNullable<VillageShape['v']['approach']>['farm'];
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };

/** m: about how big the yard's bays are, how far the tar in the joints lies under the concrete, and how far the slab goes down at its edges. */
const YARD = { bay: 5.5, tar: 0.004, deep: 0.3 };
/** m: the garden's flags, how far the lawn stands over them, how deep the paving along the house is and the bed under the wall, and half the path's width. */
const GARDEN = { flag: 0.62, gap: 0.012, lawn: 0.012, paved: 1.22, bed: 0.5, path: 0.62 };

/** The concrete's rectangle: the yard to the inside of its wall. */
export const smallFarmSlab = (farm: SmallFarm): Rect => {
  const [y, t] = [farm.yard, farm.wall / 2];
  return { minX: y.minX + t, maxX: y.maxX - t, minZ: y.minZ + t, maxZ: y.maxZ - t };
};

/** The yard as laid, in metres from the slab's north-west corner: driven in from the gateway to the barn's doors, along to its cart shed and round the house's end. */
export function smallFarmLaid(farm: SmallFarm): LaidYard {
  const s = smallFarmSlab(farm);
  const at = (x: number, z: number): [number, number] => [x - s.minX, z - s.minZ];
  const grown = (b: { x: number, z: number, halfX: number, halfZ: number }): Rect => {
    const [minX, minZ] = at(b.x - b.halfX, b.z - b.halfZ);
    return { minX, minZ, maxX: minX + b.halfX * 2, maxZ: minZ + b.halfZ * 2 };
  };
  const { x: bx, z: bz, halfZ } = farm.barn;
  const [gz, front] = [farm.gateway.z, bz - halfZ];
  const wide = s.maxX - s.minX;
  const deep = s.maxZ - s.minZ;
  return layYard(streamFor('smallFarmConcrete'), {
    wide, deep, bay: YARD.bay,
    ways: [
      [at(s.minX, gz), at(s.minX + 9, gz + 0.3), at(bx - 6, gz + 2), at(bx - 1.5, front - 2.6), at(bx, front)],
      [at(s.minX, gz), at(bx - 4, gz + 0.9), at(bx + 9, gz + 1.6), at(s.maxX - 6, gz + 4), at(s.maxX - 4.5, bz + 1)],
      [at(s.minX + 5, gz), at(s.minX + 8, gz - 6), at(s.minX + 7, s.minZ + 3)],
    ],
    walls: [{ minX: 0, minZ: 0, maxX: wide, maxZ: deep }, grown(farm.house), grown(farm.barn)],
  });
}

/** Lays the yard's concrete with its top at `top`, short of the farmhouse's garden: its bays, the tar between them and its edges' faces, one mesh. */
export function laySlab(ctx: Pick<VillageContext, 'root' | 'groups'>, farm: SmallFarm, top: number): void {
  const s = smallFarmSlab(farm);
  const yard = smallFarmLaid(farm);
  const g = smallFarmGarden(farm);
  const hole = { minX: g.inside.minX - s.minX - 0.1, maxX: g.inside.maxX - s.minX + 0.1, minZ: g.inside.minZ - s.minZ, maxZ: g.inside.maxZ - s.minZ + 0.1 };
  const mid = (g.posts[0].x + g.posts[1].x) / 2 - s.minX;
  const holes = [hole, { minX: mid - GARDEN.path, maxX: mid + GARDEN.path, minZ: hole.minZ, maxZ: g.outside.maxZ - s.minZ }]; // and out through the gate, where the path's flags are
  const pos: number[] = [];
  const uv: number[] = [];
  const normal: number[] = [];
  const quad = (pts: ReadonlyArray<readonly [number, number, number]>, uvs: ReadonlyArray<readonly [number, number]>, n: readonly [number, number, number]): void => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [p, t] = [pts[i], uvs[i]];
      if (!p || !t) continue;
      pos.push(...p);
      uv.push(...t);
      normal.push(...n);
    }
  };
  const uvAt = (x: number, z: number): [number, number] => [x / yard.wide, z / yard.deep];
  const up = [0, 1, 0] as const;
  const flat = (r: Rect, y: number, uvs: ReadonlyArray<readonly [number, number]>): void =>
    quad([[r.minX, y, r.minZ], [r.minX, y, r.maxZ], [r.maxX, y, r.maxZ], [r.maxX, y, r.minZ]], uvs, up);
  for (const r of bayRects(yard, holes)) flat(r, 0, [uvAt(r.minX, r.minZ), uvAt(r.minX, r.maxZ), uvAt(r.maxX, r.maxZ), uvAt(r.maxX, r.minZ)]);
  const tar = { x: farm.barn.x - s.minX, z: farm.barn.z - s.minZ }; // under the barn, where nobody sees the swatch
  const swatch = uvAt(tar.x + TAR_SWATCH / 2, tar.z + TAR_SWATCH / 2);
  const dark = [swatch, swatch, swatch, swatch];
  for (const r of jointRects(yard, holes)) {
    flat(r, -YARD.tar, dark);
    // The bays' two edges down to the tar, or a low look across the joint goes in over it, under the next bay and out to the field below.
    const low = -YARD.tar - 0.002;
    const [x0, x1, z0, z1] = [r.minX + JOINT_UNDER, r.maxX - JOINT_UNDER, r.minZ + JOINT_UNDER, r.maxZ - JOINT_UNDER];
    if (r.maxX - r.minX < r.maxZ - r.minZ) {
      quad([[x0, low, r.maxZ], [x0, low, r.minZ], [x0, 0, r.minZ], [x0, 0, r.maxZ]], dark, [1, 0, 0]);
      quad([[x1, low, r.minZ], [x1, low, r.maxZ], [x1, 0, r.maxZ], [x1, 0, r.minZ]], dark, [-1, 0, 0]);
    } else {
      quad([[r.minX, low, z0], [r.maxX, low, z0], [r.maxX, 0, z0], [r.minX, 0, z0]], dark, [0, 0, 1]);
      quad([[r.maxX, low, z1], [r.minX, low, z1], [r.minX, 0, z1], [r.maxX, 0, z1]], dark, [0, 0, -1]);
    }
  }
  // Its edge at the gateway, the one side of it you see.
  const [z0, z1] = [farm.gateway.z - farm.gateway.width / 2 - 0.3 - s.minZ, farm.gateway.z + farm.gateway.width / 2 + 0.3 - s.minZ];
  quad([[0, -YARD.deep, z0], [0, -YARD.deep, z1], [0, 0, z1], [0, 0, z0]], [uvAt(YARD.deep, z0), uvAt(YARD.deep, z1), uvAt(0, z1), uvAt(0, z0)], [-1, 0, 0]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const slab = new THREE.Mesh(geo, laidYardMaterial(yard, tar));
  slab.name = 'small farm concrete';
  slab.position.set(s.minX, top, s.minZ);
  slab.receiveShadow = true;
  const apron = new THREE.Group(); // in a group of its own, which the village merges (a lone mesh would be removed from the scene by the merge)
  apron.add(slab);
  ctx.root.add(apron);
  ctx.groups.push(apron);
}

/** A tuft or a dock standing somewhere on the yard: which, where, its turn and its size. */
export interface YardWeed { kind: 'grass' | 'dock'; x: number; z: number; yaw: number; size: number }

/** Where the yard's weeds grow: along the inside foot of its wall, clear of the gateway and the trough, and a few small ones up through the joints where nothing drives. */
export function smallFarmWeeds(farm: SmallFarm): YardWeed[] {
  const random = streamFor('smallFarmWeeds');
  const s = smallFarmSlab(farm);
  const { trough, piers } = smallFarmYardSpots(farm);
  const out: YardWeed[] = [];
  const add = (x: number, z: number, size: number, docks: number): void => void out.push({ kind: random() < docks ? 'dock' : 'grass', x, z, yaw: random() * Math.PI * 2, size });
  const sides: ReadonlyArray<readonly [number, number, number, number]> = [
    [s.minX, s.minZ, s.maxX, s.minZ], [s.maxX, s.minZ, s.maxX, s.maxZ], [s.maxX, s.maxZ, s.minX, s.maxZ], [s.minX, s.maxZ, s.minX, s.minZ],
  ];
  for (const [x0, z0, x1, z1] of sides) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const [ux, uz] = [(x1 - x0) / len, (z1 - z0) / len];
    for (let d = 0.3; d < len - 0.3; d += 0.35 + random() ** 2 * 3.2) { // in clumps, with bare foot between
      const inwards = 0.05 + random() * 0.13;
      const [x, z] = [x0 + ux * d - uz * inwards, z0 + uz * d + ux * inwards];
      const size = 0.35 + random() * 0.5;
      if (Math.abs(x - trough.x) < 1.3 && Math.abs(z - trough.z) < 1) continue;
      if (piers.some((p) => Math.abs(x - p.x) < 1 && Math.abs(z - p.z) < 0.5) || (x < s.minX + 1 && Math.abs(z - farm.gateway.z) < farm.gateway.width / 2 + 0.3)) continue;
      add(x, z, size, 0.16);
    }
  }
  const yard = smallFarmLaid(farm);
  const clear = [farm.house, farm.barn].map((b) => ({ minX: b.x - b.halfX - 0.4, maxX: b.x + b.halfX + 0.4, minZ: b.z - b.halfZ - 0.4, maxZ: b.z + b.halfZ + 0.4 }));
  const { outside } = smallFarmGarden(farm);
  for (const b of yard.bays) {
    const [x, z] = [s.minX + b.x, s.minZ + b.z + random() * b.d];
    const quiet = z < farm.gateway.z - 5 || x > farm.barn.x + farm.barn.halfX + 5;
    const kept = random() < 0.4;
    if (!kept || !quiet || b.x < 1 || [...clear, outside].some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)) continue;
    add(x, z, 0.16 + random() * 0.16, 0);
  }
  return out;
}

/** How much of a weed's sprig is kept in the yard and at the lawns' edges: trodden short, under its flowering stalks. */
const SHORT = 0.55;

/** Grows them, one mesh from two of each kind, their feet on the concrete at `top`. */
export function growWeeds(ctx: Pick<VillageContext, 'root' | 'groups'>, farm: SmallFarm, top: number): void {
  const random = streamFor('smallFarmWeedModels');
  const models = { grass: [0, 1, 2].map(() => weedModel('grass', random, { light: true, top: SHORT })), dock: [0, 1].map(() => weedModel('dock', random, { light: true, top: SHORT })) };
  const m = new THREE.Matrix4();
  const geos = smallFarmWeeds(farm).map((w, i) => {
    const list = models[w.kind];
    const model = list[i % list.length] ?? models.grass[0];
    if (!model) throw new TypeError('no weed to grow');
    m.compose(new THREE.Vector3(w.x, top, w.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), w.yaw), new THREE.Vector3(w.size, w.size, w.size));
    return model.clone().applyMatrix4(m);
  });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(mergeGeometries(geos), weedMaterial('grass')));
  group.name = 'small farm weeds';
  ctx.root.add(group);
  ctx.groups.push(group);
}

/** Lays the farmhouse's front garden, its paving level with the yard's concrete at `top`: the wall, the posts and the gate, the flags, the lawns and the flower beds. */
export function layGarden(ctx: Pick<VillageContext, 'root' | 'groups' | 'M' | 'fixedBox'>, farm: SmallFarm, top: number): void {
  const { M } = ctx;
  const g = smallFarmGarden(farm);
  const group = new THREE.Group();
  group.name = 'small farm garden';
  const random = streamFor('smallFarmGarden');
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);
    return mesh;
  };
  const wall = new THREE.Group();
  for (const [sides, height] of [[g.runs, g.height], [g.sides, g.height - 0.02]] as const) wall.add(drystoneWall({ // the sides 2 cm lower, as the yard's are, so their copings never lie in one plane
    sides, heights: { heightAt: () => top }, fixedBox: ctx.fixedBox, random, stone: M.stone, cap: M.stone,
    look: { height, thickness: g.thick, piece: GARDEN_PIECE, sink: 0.4, tile: 0.8, coping: 0.1, copingOver: 0.08, copingLonger: 0.03, copingSink: 0.02, copingTile: 0.5, footing: 'middle', throughStones: false },
    collider: (p) => {
      const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
      const [along, across] = [p.length / 2, (g.thick + 0.08) / 2];
      ctx.fixedBox(p.x, top + g.height / 2, p.z, alongZ ? across : along, g.height / 2 + 0.08, alongZ ? along : across);
    },
  }));
  wall.name = 'small farm garden wall';
  group.add(wall);
  // The posts: dressed stone, squared, under a flat cap.
  const mats: GateMaterials = { post: M.dressed, cap: M.dressed, wood: M.timber, iron: M.iron };
  const stand = (pieces: readonly GatePiece[], x: number, z: number, yaw = 0, name = ''): void => {
    const held = new THREE.Group();
    held.name = name;
    held.position.set(x, top, z);
    held.rotation.y = yaw;
    for (const p of pieces) {
      const mat = mats[p.role];
      if (!mat) throw new Error(`no material for a ${p.role}`);
      held.add(new THREE.Mesh(p.geo, mat));
    }
    group.add(held);
  };
  const { post, postHeight, gate } = g;
  for (const p of g.posts) {
    stand(gatePostPieces('square', { w: post, h: postHeight + 0.4, mid: (postHeight - 0.4) / 2, tile: 0.8, cap: { w: post + 0.08, h: 0.08, y: postHeight + 0.035 } }), p.x, p.z, 0, 'garden gatepost');
    ctx.fixedBox(p.x, top + postHeight / 2, p.z, post / 2, postHeight / 2 + 0.07, post / 2);
  }
  // The gate, hooked back open against the path's edge, so there is always a way to the door.
  stand(gateLeafPieces('garden', gate.len, { latch: -1 }), gate.x, gate.z, gate.yaw, 'garden gate');
  stand(gateHookPieces('garden', gate.off), gate.x, gate.z);
  stand(gateCatchPieces('garden', { post: post / 2, side: -1 }), g.posts[1]?.x ?? 0, g.posts[1]?.z ?? 0);
  ctx.fixedBox(gate.box.x, top + 0.48, gate.box.z, gate.box.hx, 0.44, gate.box.hz);

  // The flags: along the house's front and round its corners, and down the path out between the posts. Each a stone of its own, a few millimetres up or down.
  const { inside, front, x: mid } = g;
  const paved = front + GARDEN.paved;
  const flag = (x0: number, x1: number, z0: number, z1: number): void => {
    const [w, d] = [x1 - x0 - GARDEN.gap, z1 - z0 - GARDEN.gap];
    const geo = worldBox(w, 0.09, d, 1);
    // The paving's picture is four flags: each stone here is one of them, so no painted joint crosses it.
    const [pos, nor, uv] = [geo.getAttribute('position'), geo.getAttribute('normal'), geo.getAttribute('uv')];
    const [cu, cv, turn] = [random() < 0.5 ? 0 : 0.5, random() < 0.5 ? 0 : 0.5, random() < 0.5];
    for (let i = 0; i < pos.count; i++) {
      const [a, b] = [pos.getX(i) / w + 0.5, pos.getZ(i) / d + 0.5];
      const [s, t] = nor.getY(i) > 0.5 ? (turn ? [b, a] : [a, b]) : [a * 0.9 + 0.05, 0.1];
      uv.setXY(i, cu + 0.03 + s * 0.44, cv + 0.03 + t * 0.44);
    }
    put(geo.translate((x0 + x1) / 2, top - 0.045 - random() * 0.004, (z0 + z1) / 2), M.paving);
  };
  /** Courses of flags over a rectangle, each course's joints broken from the last's. */
  const paving = (r: Rect): void => {
    const rows = Math.max(1, Math.round((r.maxZ - r.minZ) / GARDEN.flag));
    const d = (r.maxZ - r.minZ) / rows;
    for (let k = 0; k < rows; k++) {
      let x = r.minX;
      while (x < r.maxX - 1e-6) {
        let next = x + (x === r.minX && k % 2 ? 0.55 : 1) * (0.5 + random() * 0.45);
        if (next > r.maxX - 0.28) next = r.maxX;
        flag(x, next, r.minZ + k * d, r.minZ + (k + 1) * d);
        x = next;
      }
    }
  };
  const house = { minX: farm.house.x - farm.house.halfX, maxX: farm.house.x + farm.house.halfX };
  paving({ minX: inside.minX, maxX: inside.maxX, minZ: front - 0.02, maxZ: paved });
  paving({ minX: inside.minX, maxX: house.minX + 0.02, minZ: inside.minZ, maxZ: front - 0.02 });
  paving({ minX: house.maxX - 0.02, maxX: inside.maxX, minZ: inside.minZ, maxZ: front - 0.02 });
  paving({ minX: mid - GARDEN.path, maxX: mid + GARDEN.path, minZ: paved, maxZ: g.outside.maxZ });
  // A lawn each side of the path and a bed of flowers beyond it, under the wall.
  const bed = inside.maxZ - GARDEN.bed;
  const [u0, u1] = [BEDDING_PAGE.soil[0] + BEDDING_INSET, BEDDING_PAGE.soil[1] - BEDDING_INSET];
  const soil: THREE.BufferGeometry[] = [];
  for (const [minX, maxX] of [[inside.minX, mid - GARDEN.path], [mid + GARDEN.path, inside.maxX]] as const) {
    put(worldBox(maxX - minX, 0.1, bed - paved, 1).translate((minX + maxX) / 2, top + GARDEN.lawn - 0.05, (paved + bed) / 2), lawnMaterial());
    const n = Math.ceil((maxX - minX) / 0.4);
    for (let k = 0; k < n; k++) { // the soil, dished up a little to the wall
      const strip = new THREE.PlaneGeometry((maxX - minX) / n, GARDEN.bed + 0.04).rotateX(-Math.PI / 2 - 0.09).translate(minX + ((k + 0.5) * (maxX - minX)) / n, top + 0.012, (bed + inside.maxZ) / 2);
      const uv = strip.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), 0.05 + 0.85 * uv.getY(i));
      strip.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(uv.count * 3).fill(0.9), 3));
      soil.push(strip.toNonIndexed());
    }
    const clumps = Math.round((maxX - minX) / 0.62);
    for (let k = 0; k < clumps; k++) {
      const geo = flowerClump(random, { r: 0.15 + random() * 0.05, trails: false, index: Math.floor(random() * 6), size: 0.8 + random() * 0.45 });
      geo.translate(minX + 0.45 + ((maxX - minX - 0.9) * (k + 0.3 + random() * 0.4)) / clumps, top + 0.01, bed + 0.2 + random() * 0.08);
      soil.push(geo);
    }
  }
  // Soil under the flags too, a hand below their tops, so it is that you see down a joint and not the field.
  const under = (r: Rect): void => {
    const [nx, nz] = [Math.ceil((r.maxX - r.minX) / 0.8), Math.ceil((r.maxZ - r.minZ) / 0.8)];
    const [w, d] = [(r.maxX - r.minX) / nx, (r.maxZ - r.minZ) / nz];
    for (let k = 0; k < nx * nz; k++) {
      const cell = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(r.minX + ((k % nx) + 0.5) * w, top - 0.028, r.minZ + (Math.floor(k / nx) + 0.5) * d);
      const uv = cell.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), 0.05 + 0.85 * uv.getY(i));
      cell.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(uv.count * 3).fill(0.7), 3));
      soil.push(cell.toNonIndexed());
    }
  };
  under({ minX: inside.minX, maxX: inside.maxX, minZ: front, maxZ: inside.maxZ });
  under({ minX: mid - GARDEN.path - 0.01, maxX: mid + GARDEN.path + 0.01, minZ: inside.maxZ, maxZ: g.outside.maxZ - 0.01 });
  for (const [minX, maxX] of [[inside.minX, house.minX], [house.maxX, inside.maxX]] as const) under({ minX, maxX, minZ: inside.minZ, maxZ: front });
  put(mergeGeometries(soil), M.bedding);
  // Tufts the mower misses along the lawns' edges, leaning out over the flags and the soil.
  const blades = [0, 1, 2].map(() => weedModel('grass', random, { light: true, top: SHORT }));
  const edge: THREE.BufferGeometry[] = [];
  const tuft = (x: number, z: number): void => {
    const size = 0.09 + random() * 0.1;
    const blade = blades[Math.floor(random() * blades.length)];
    if (blade) edge.push(blade.clone().scale(size, size, size).rotateY(random() * Math.PI * 2).translate(x, top + 0.004, z));
  };
  for (const [minX, maxX, path] of [[inside.minX, mid - GARDEN.path, 1], [mid + GARDEN.path, inside.maxX, -1]] as const) {
    for (const z of [paved, bed]) for (let x = minX + 0.05; x < maxX; x += 0.06 + random() * 0.2) tuft(x, z);
    for (let z = paved; z < bed; z += 0.05 + random() * 0.15) tuft(path > 0 ? maxX : minX, z);
  }
  put(mergeGeometries(edge), weedMaterial('grass'));
  ctx.root.add(group);
  ctx.groups.push(group);
}

let lawn: THREE.MeshStandardMaterial | null = null;
/** The garden's grass, and the lane houses' lawns' (#1516): the ground kit's, made once. */
export const lawnMaterial = (): THREE.MeshStandardMaterial => (lawn ??= grassMaterial(1, 1.5, 256));
