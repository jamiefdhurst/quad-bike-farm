// The pub's car park's edge drawn (#1536), where carPark.ts has it: the low stone wall round it on its piers, the kerbs, the planted strip along the road, the hedge at the
// back, the stepped way down the bank to the pub with its handrail, the pub's board by the way in, and the pavement's two ends dropping to that. All of it in the
// village's own materials but the board's face, so the street's merge draws it in the calls it had.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../core/random.ts';
import { treadTop, CAR_PARK_BOARD, CAR_PARK_KERB, CAR_PARK_WALL, type CarParkEdge as Edge } from './carPark.ts';
import { MOUTH_KERB } from './garageCorner.ts';
import { Laid, layFootway, layKerbStrip } from './garageCornerProps.ts';
import type { FootwayStation } from './laneFootway.ts';
import { GroundGrid } from './groundTiles.ts';
import { gardenShrubModel, BEDDING_INSET, BEDDING_PAGE } from './kits/nature.ts';
import { paletteMaterial } from './kits/palette.ts';
import { copedWall } from './kits/copedWall.ts';
import { gatePostPieces } from './kits/gates.ts';
import { plantsMaterial, Sheet, LEAVES, LIFT } from './laneGardenProps.ts';
import { worldBox } from './outbuildingProps.ts';
import { signFace } from './roadSigns.ts';
import { clipped, type HedgeRow } from './streetGardenProps.ts';
import { flowerClump } from './villageKit.ts';
import { carParkEdgeOf, VILLAGE_SOLID } from './villagePlaces.ts';
import { fasciaTexture } from './villageTextures.ts';
import type { VillageContext } from './villageBuildings.ts';

/** The name of the group of what throws no shadow round the car park: what lies flat, and what has a plainer shape inside it that throws its own (villageProps.ts). */
export const CAR_PARK_GROUND = 'car-park-ground';

type HeightAt = (x: number, z: number) => number;

/** A box of `material` in the world, its texture `tile` m a repeat. */
function boxIn(into: THREE.Object3D, material: THREE.Material, [w, h, d]: readonly number[], [x, y, z]: readonly number[], tile = 0.6): THREE.Mesh {
  const m = new THREE.Mesh(worldBox(w, h, d, tile), material);
  m.position.set(x, y, z);
  into.add(m);
  return m;
}

/** A box laid flat with its timber's grain along it, which the texture has running up. */
function beamIn(into: THREE.Object3D, material: THREE.Material, size: readonly number[], at: readonly number[], tile: number): THREE.Mesh {
  const m = boxIn(into, material, size, at, tile);
  const uv = m.geometry.getAttribute('uv');
  for (let f = 0; f < 24; f += 4) { // (four corners a face: turned where its longer side runs across the texture)
    const [us, vs] = [[0, 1, 2, 3].map((i) => uv.getX(f + i)), [0, 1, 2, 3].map((i) => uv.getY(f + i))];
    if (Math.max(...us) - Math.min(...us) > Math.max(...vs) - Math.min(...vs)) us.forEach((u, i) => uv.setXY(f + i, vs[i], u));
  }
  return m;
}

/** Builds everything round the pub's car park. */
export function buildCarParkEdge(ctx: VillageContext): void {
  const { S, M, heights } = ctx;
  if (!S.pub) return;
  const c = S.carPark;
  const edge = carParkEdgeOf(S);
  const level = heights.heightAt((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2);
  const grid = new GroundGrid({ minX: Math.floor(c.minX) - 3, maxX: Math.ceil(edge.way.maxX) + 3, minZ: Math.floor(c.minZ) - 3, maxZ: Math.ceil(c.maxZ) + 6 }, heights.heightAt);
  const at: HeightAt = (x, z) => grid.surfaceAt(x, z);
  const group = ctx.rootGroup('car-park-edge');
  const ground = ctx.rootGroup(CAR_PARK_GROUND);
  for (const k of edge.kerbs) {
    const up = CAR_PARK_KERB.up + 0.2;
    boxIn(ground, M.kerb, [k.maxX - k.minX, up, k.maxZ - k.minZ], [(k.minX + k.maxX) / 2, level + CAR_PARK_KERB.up - up / 2, (k.minZ + k.maxZ) / 2]);
  }
  buildWall(ctx, group, ground, edge, at);
  backHedge(ctx, group, ground, level);
  plantStrip(ctx, group, edge, at);
  wayToPub(ctx, group, ground, edge, at);
  standBoard(ctx, group, edge, at);
  layCrossing(ctx, ground);
}

/** The wall and its piers, in the village's stone with a coping on edge, solid length by length. */
function buildWall(ctx: VillageContext, group: THREE.Object3D, ground: THREE.Object3D, { walls, piers }: Edge, at: HeightAt): void {
  const { M, fixedBox, heights } = ctx;
  const { h, thick, pier, tall } = CAR_PARK_WALL;
  const wall = copedWall({
    sides: walls, heights, stone: M.stone, h, thick, random: stream(1536, 'carParkWall'), stones: [0.13, 0.08], core: true,
    piece: (p) => {
      const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
      const top = p.top + 0.22;
      fixedBox(p.x, (top + p.bottom) / 2, p.z, alongZ ? thick / 2 : p.length / 2, (top - p.bottom) / 2, alongZ ? p.length / 2 : thick / 2);
    },
  });
  group.add(wall);
  ground.add(wall.children[wall.children.length - 1]); // the coping's stones: what they stand round throws their shadow
  for (const { x, z } of piers) {
    const y = at(x, z);
    for (const q of gatePostPieces('stone', { w: pier, h: tall - 0.07, sink: 0.45, cap: pier + 0.07 })) if (q.role !== 'footing') group.add(new THREE.Mesh(q.geo.translate(x, y, z), M.stone));
    fixedBox(x, y + tall / 2 - 0.2, z, pier / 2, tall / 2 + 0.2, pier / 2);
  }
}

/** The hedge along the back, clipped as the street's are, where its collider is (villageBuildings.ts `buildCarPark`). */
function backHedge(ctx: VillageContext, group: THREE.Object3D, ground: THREE.Object3D, level: number): void {
  const c = ctx.S.carPark;
  const { over, half, out } = VILLAGE_SOLID.carParkHedge;
  const [from, to, z] = [c.minX - over, c.maxX + over, c.minZ - out];
  const n = Math.ceil((to - from) / 1.6);
  const rows = Array.from({ length: n + 1 }, (_, i): HedgeRow => {
    const x = from + ((to - from) * i) / n;
    return { left: [x, z - half], right: [x, z + half], h: 1.4 };
  });
  ground.add(new THREE.Mesh(clipped(rows, () => level, stream(1536, 'carParkHedge')), ctx.M.hedge));
  boxIn(group, ctx.M.hedge, [to - from - 0.3, 1.45, half * 2 - 0.24], [(from + to) / 2, level + 0.52, z], 1); // a plain one inside it for its shadow
}

/** The strip along the road: soil between the kerb and the wall, low shrubs and a few clumps of flowers before them. */
function plantStrip(ctx: VillageContext, group: THREE.Object3D, { beds, shrubs }: Edge, at: HeightAt): void {
  const random = stream(1536, 'carParkPlants');
  const soil = new Sheet();
  const [s0, s1] = [BEDDING_PAGE.soil[0] + BEDDING_INSET, BEDDING_PAGE.soil[1] - BEDDING_INSET];
  const dug: HeightAt = (x, z) => at(x, z) + LIFT.soil + 0.02;
  const low: THREE.BufferGeometry[] = [];
  const whole = (a: number, b: number): number[] => [a, ...Array.from({ length: Math.max(0, Math.ceil(b) - Math.floor(a) - 1) }, (_, i) => Math.floor(a) + 1 + i), b];
  for (const b of beds) {
    const [xs, zs] = [whole(b.minX, b.maxX), whole(b.minZ, b.maxZ)];
    for (let i = 1; i < xs.length; i++) for (let k = 1; k < zs.length; k++) {
      const [x, z] = [Math.floor(xs[i - 1]), Math.floor(zs[k - 1])];
      soil.top(xs[i - 1], xs[i], zs[k - 1], zs[k], dug, (u, v) => [s0 + (s1 - s0) * (u - x), 0.35 + 0.3 * (v - z)], 0.9);
    }
    for (let x = b.minX + 0.35; x < b.maxX - 0.2; x += 1.6 + random() * 0.7) {
      const z = b.minZ + 0.24 + random() * 0.1;
      low.push(flowerClump(random, { r: 0.17, trails: false, index: 1 + Math.floor(random() * 2), size: 0.8 + random() * 0.3 }).translate(x, dug(x, z), z));
    }
  }
  // (With what casts a shadow, though it lies in the wall's own shade: apart, the two materials would be two draw calls more.)
  group.add(new THREE.Mesh(soil.geometry(true), ctx.M.bedding));
  group.add(new THREE.Mesh(mergeGeometries(low), ctx.M.bedding));
  const blossom = [null, '#e9e2ee', null, null, '#c0587f', null];
  group.add(new THREE.Mesh(mergeGeometries(shrubs.map((s, i) => gardenShrubModel(random, { height: s.h, leaf: LEAVES[i % LEAVES.length], flower: blossom[i % blossom.length], column: i % 3 ? 'alder' : 'hazel' })
    .translate(s.x, dug(s.x, s.z), s.z))), plantsMaterial()));
}

/** The way down the bank to the pub's terrace: a gravel tread to each step, held by a sleeper across its lower edge, and a timber handrail down its north side. */
function wayToPub(ctx: VillageContext, group: THREE.Object3D, ground: THREE.Object3D, edge: Edge, at: HeightAt): void {
  const { M, fixedBox } = ctx;
  const { way, treads, rail } = edge;
  const gravel = new Laid(1);
  const z = (way.minZ + way.maxZ) / 2;
  const fall = (x: number): number => Math.max(at(x, way.minZ), at(x, z), at(x, way.maxZ)); // the bank falls to the south too
  const sleeper = 0.12;
  for (let i = 0; i + 1 < treads.length; i++) {
    const [a, b] = [treads[i], treads[i + 1]];
    const [ya, yb] = [treadTop(edge, i, a, fall), treadTop(edge, i, b, fall)];
    const end = b - sleeper + 0.01;
    const ye = ya + ((yb - ya) * (end - a)) / (b - a);
    gravel.sheet([way.minZ, way.maxZ].map((v) => [[a - 0.01, ya, v], [end, ye, v]]));
    gravel.side([[a, ya, way.minZ], [end, ye, way.minZ]], 0, () => -0.3);
    gravel.side([[end, ye, way.maxZ], [a, ya, way.maxZ]], 0, () => -0.3);
    beamIn(ground, M.weathered, [sleeper, 0.24, way.maxZ - way.minZ + 0.08], [b - sleeper / 2, ye + 0.012 - 0.12, z], 0.9);
  }
  ground.add(gravel.mesh(paletteMaterial('gravel')));
  const foot = rail.map((p) => at(p.x, p.z));
  rail.forEach((p, i) => { boxIn(group, M.timber, [0.09, 1.35, 0.09], [p.x, foot[i] + 0.275, p.z], 0.6); });
  for (let i = 1; i < rail.length; i++) {
    const [p, q] = [rail[i - 1], rail[i]];
    const [dx, dy] = [q.x - p.x, foot[i] - foot[i - 1]];
    for (const [up, tall, deep] of [[0.94, 0.05, 0.12], [0.5, 0.09, 0.035]]) {
      const bar = beamIn(group, M.timber, [Math.hypot(dx, dy) + 0.06, tall, deep + (i % 2) * 0.006], [(p.x + q.x) / 2, (foot[i - 1] + foot[i]) / 2 + up, p.z + (up < 0.6 ? 0.05 : 0)], 0.6);
      bar.rotation.z = Math.atan2(dy, dx);
    }
    const [bottom, top] = [Math.min(foot[i - 1], foot[i]) - 0.2, Math.max(foot[i - 1], foot[i]) + 0.95];
    fixedBox((p.x + q.x) / 2, (bottom + top) / 2, p.z, dx / 2 + 0.045, (top - bottom) / 2, 0.045);
  }
}

/** The pub's own board by the way in, on two timber posts behind the wall, its face to the street. */
function standBoard(ctx: VillageContext, group: THREE.Object3D, { board }: Edge, at: HeightAt): void {
  const { M, fixedBox, S } = ctx;
  const { wide, high, foot, posts, post } = CAR_PARK_BOARD;
  const y = Math.max(at(board.x - posts, board.z), at(board.x + posts, board.z));
  const mid = y + foot + high / 2;
  for (const s of [-1, 1]) {
    const x = board.x + s * posts;
    boxIn(group, M.timber, [post, foot + high + 0.5, post], [x, y + (foot + high + 0.06) / 2 - 0.19, board.z]);
    group.add(new THREE.Mesh(new THREE.ConeGeometry(post * 0.82, 0.05, 4, 1).rotateY(Math.PI / 4).translate(x, y + foot + high + 0.115, board.z), M.timber));
    fixedBox(x, y + 0.7, board.z, post / 2, 0.9, post / 2);
  }
  const front = board.z + post / 2;
  boxIn(group, M.timber, [wide, high, 0.03], [board.x, mid, front + 0.013]);
  for (const s of [-1, 1]) {
    boxIn(group, M.paintDark, [wide + 0.05, 0.045, 0.055], [board.x, mid + s * high / 2, front + 0.02]);
    boxIn(group, M.paintDark, [0.045, high - 0.043, 0.055], [board.x + s * (wide / 2), mid, front + 0.02]);
  }
  const name = S.pub?.name ?? '';
  const face = signFace(fasciaTexture(stream(1536, 'carParkBoard'), { text: 'Car Park', sub: name, bg: '#1b2f22', fg: '#efe3b4', width: 640, height: 320, font: 'bold 118px Georgia, serif' }), { roughness: 0.7, metalness: 0 });
  face.userData.flat = true; // (the board behind it throws its shadow)
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(wide - 0.04, high - 0.04).translate(board.x, mid, front + 0.034), face));
}

/** The pavement's two ends dropping to the way in, in its own flags and kerb, and the kerb laid flush along the road's edge between them. */
function layCrossing(ctx: VillageContext, ground: THREE.Object3D): void {
  const { S, M, heights: { heightAt } } = ctx;
  const [paving, kerb] = [new Laid(1), new Laid(1)];
  for (const { run, meets, ends } of S.crossing) {
    // Its end by the street's own strip goes in under that a little, as two edges that only met left a dark crack between them.
    const under = (s: FootwayStation, by: number): FootwayStation => ({ kerb: [s.kerb[0] + by, s.kerb[1] - 0.004], back: [s.back[0] + by, s.back[1] + 0.004], lift: s.lift - 0.001 });
    const laid = meets === 'first' ? [under(run[0], -0.03), ...run.slice(1)] : [...run.slice(0, -1), under(run[run.length - 1], 0.03)];
    layFootway(laid, { paving, kerb, heightAt, ends, joins: meets });
  }
  const [west, east] = S.crossing;
  if (!west || !east) return;
  const [a, b] = [west.run[west.run.length - 1].kerb, east.run[0].kerb];
  const n = Math.round(b[0] - a[0]);
  const line = Array.from({ length: n + 1 }, (_, i): [number, number] => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  layKerbStrip(kerb, heightAt, line, [0, -MOUTH_KERB.wide], MOUTH_KERB.lift);
  ground.add(paving.mesh(M.paving), kerb.mesh(M.kerb));
}
