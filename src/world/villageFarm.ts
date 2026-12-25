// The small farm on the lane's approach to Nether Thornby (#819): a stone farmhouse (villageHouses.ts) and a stone barn round a walled yard, its gateway on a track
// from the lane. The yard is a concrete apron inside a drystone wall with coping, with a trough, barrels, pallets and milk churns. Built from the village kit in the
// village's `ctx` (villageProps.ts); the farmhouse itself is `buildHouse`.

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import { barrelTexture } from './neighbourTextures.ts';
import { frameFor, mixed, type VillageContext, type BuildingOf } from './villageBuildings.ts';
import { shellAndRoof, type Frame } from './villageKit.ts';
import { dressBarn } from './stoneBarn.ts';
import { paletteMaterial } from './kits/palette.ts';
import { drystoneWall, type WallSide } from './kits/walls.ts';
import type { VillageShape } from './village.ts';
import { smallFarmWallRuns, smallFarmYardSpots, barnLeanToPosts, SMALL_FARM_PIECE, VILLAGE_SOLID } from './villagePlaces.ts';

/** The small farm as the village's layout has it: its yard, wall and gateway, and its house and barn. */
type SmallFarm = NonNullable<VillageShape['v']['approach']>['farm'];

/**
 * The stone barn, in its own frame (its front, with the cart door, faces the yard): rubble walls on a plinth with dressed quoins at the corners, a pair of painted board
 * doors for the machinery under a stone lintel, louvred windows and rows of splayed ventilation slits set into the stone (stoneBarn.ts, #1510), a tin roof with gutters and a
 * lean-to cart shed on posts at the east end. `yardTop` is the height of the yard's concrete, which the doors' sill meets (the barn's own floor if not given).
 */
export function buildBarn(ctx: Parameters<typeof frameFor>[0] & Pick<VillageContext, 'M'>, b: BuildingOf<'barn'> | undefined, yardTop?: number): Frame {
  if (!b) throw new TypeError('the small farm has no barn'); // framing it threw
  const { M } = ctx;
  const f = frameFor(ctx, b);
  const m = mixed(M, { wall: M.stone, roof: M.tin, ridgeCap: M.tin, iron: M.gutter }); // its downpipes in the gutters' metal
  // Its downpipes stand on the stone between the last slit and the corner's quoins, clear of the lean-to's roof.
  const down = [1 - b.halfX, b.halfX - 1];
  shellAndRoof(f, b, m, { eave: 0.45, solidWalls: false, gables: false, pipes: { front: down, back: down }, ground: yardTop === undefined ? () => 0 : () => yardTop - f.y0 });
  dressBarn(f, b, M, 0.7, yardTop === undefined ? 0 : yardTop - f.y0);
  f.solid(0, b.wallHeight / 2, 0, b.halfX, b.wallHeight / 2 + 0.6, b.halfZ);
  // The lean-to cart shed on the east end: a roof sloping down from the end wall on three posts, open to the yard, with a cart wheel leant against the wall.
  const L = VILLAGE_SOLID.leanTo;
  const pitch = 0.22;
  const rx = b.halfX + L / 2; // the roof sheet's middle
  const ry = b.wallHeight - 0.9;
  const roof = f.box(L + 0.5, 0.1, b.halfZ * 2 + 0.6, M.tin, rx, ry, 0, 1);
  roof.rotation.z = -pitch;
  // The sheet's underside at x, so the rafters, the plate and the posts all reach it rather than stopping short (found testing #1204: it floated over the posts).
  const under = (x: number): number => ry - (x - rx) * Math.tan(pitch) - 0.05 / Math.cos(pitch);
  for (const z of [-b.halfZ - 0.1, b.halfZ + 0.1]) f.box(L + 0.4, 0.14, 0.12, M.timber, rx, under(rx) - 0.065, z, 0.6).rotation.z = -pitch;
  const posts = barnLeanToPosts(b); // where the placement list has them (villagePlaces.ts, #1228)
  const px = posts[0]?.x ?? NaN;
  const plateTop = under(px + 0.1) + 0.03; // a few cm into the sheet at its low edge, so no light shows between them
  f.box(0.2, 0.2, b.halfZ * 2 + 0.4, M.timber, px, plateTop - 0.1, 0, 0.6); // the wall plate along the post tops
  const postH = plateTop - 0.18;
  for (const { z } of posts) {
    f.box(0.2, postH, 0.2, M.timber, px, postH / 2, z, 0.6);
    f.box(0.5, 0.2, 0.5, paletteMaterial('dressedStone'), px, -0.1, z, 1);
    f.solid(px, postH / 2, z, VILLAGE_SOLID.barnPost, postH / 2, VILLAGE_SOLID.barnPost);
  }
  // A cart wheel leant against the end wall: iron tyre, felloes, ten spokes and a hub, its foot on the ground and its top on the wall.
  const R = 0.56;
  const lean = 0.2;
  const wheel = new THREE.Group();
  wheel.position.set(b.halfX + 2 * R * Math.sin(lean) + 0.08, 0, 1.0);
  wheel.rotation.z = lean; // its top towards the wall
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
    const o = new THREE.Mesh(geo, mat);
    o.position.y = R;
    wheel.add(o);
    return o;
  };
  part(new THREE.TorusGeometry(R, 0.035, 6, 24), M.gutter).rotation.y = Math.PI / 2;
  part(new THREE.TorusGeometry(R - 0.06, 0.04, 6, 24), M.weathered).rotation.y = Math.PI / 2;
  part(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 10), M.weathered).rotation.z = Math.PI / 2;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, R - 0.12, 6), M.weathered); // from inside the hub to inside the felloe
    spoke.position.set(0, R + Math.cos(a) * (R / 2), Math.sin(a) * (R / 2));
    spoke.rotation.x = a;
    wheel.add(spoke);
  }
  f.group.add(wheel);
  return f;
}

/** The height of the top of the yard's concrete, a flat slab a hand over the ground in the yard's middle. */
export const apronTop = (heights: VillageContext['heights'], { yard: y }: SmallFarm): number => heights.heightAt((y.minX + y.maxX) / 2, (y.minZ + y.maxZ) / 2) + 0.05;

/**
 * The yard's drystone wall along `sides` (each straight along x or z), `h` above the ground and `d` thick: the walls kit's, laid as this yard's always was,
 * in pieces no longer than 6 m standing on the ground at their middles with 60 cm in it, under a rounded coping of the same stone 16 cm deep and 8 cm proud of
 * each face, and solid a piece from 10 cm under the ground to 10 cm over the wall's top, as thick as the coping.
 */
function wallRun(ctx: VillageContext, sides: readonly WallSide[], d: number, h: number): THREE.Group {
  const { M, heights, fixedBox, random } = ctx;
  return drystoneWall({
    sides, heights, fixedBox, random, stone: M.stone, cap: M.stone,
    look: { height: h, thickness: d, piece: SMALL_FARM_PIECE, sink: 0.6, tile: 0.8, coping: 0.16, copingOver: 0.16, copingLonger: 0.04, copingSink: 0.02, copingTile: 0.5, footing: 'middle', throughStones: false },
    collider: (p) => {
      const along = p.length / 2;
      const across = (d + 0.16) / 2;
      const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
      fixedBox(p.x, p.ground + h / 2, p.z, alongZ ? across : along, h / 2 + 0.1, alongZ ? along : across);
    },
  });
}

/** A stone gatepier: a squared block with a capstone, 0.6 m square and `h` tall, standing on the ground. */
function pier(ctx: VillageContext, x: number, z: number, h: number): void {
  const { M, heights } = ctx;
  const gy = heights.heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, gy, z);
  const block = new THREE.Mesh(worldBox(0.6, h + 0.6, 0.6, 0.6), M.stone);
  block.position.y = (h - 0.6) / 2;
  g.add(block);
  const cap = new THREE.Mesh(worldBox(0.76, 0.14, 0.76, 0.5), M.render);
  cap.position.y = h + 0.07;
  g.add(cap);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.render);
  ball.position.y = h + 0.14;
  g.add(ball);
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(x, gy + h / 2, z, VILLAGE_SOLID.pier, h / 2 + 0.1, VILLAGE_SOLID.pier);
}

/**
 * The walled yard: a concrete apron on the levelled ground, the drystone wall round it with its gateway in the west wall between two piers and an open five-bar gate
 * tied back along the wall inside, a stone trough, barrels, a stack of pallets and milk churns by the farmhouse door.
 */
export function buildFarmYard(ctx: VillageContext, farm: SmallFarm): void {
  const { M, heights, random } = ctx;
  const y = farm.yard;
  const cx = (y.minX + y.maxX) / 2;
  const cz = (y.minZ + y.maxZ) / 2;
  const wall = farm.wall;
  const gz = farm.gateway.z;
  const half = farm.gateway.width / 2;
  // Its underside is in the ground and never seen, so it is left off (BoxGeometry's -y face, the fourth of six, six indices each), as the neighbour's hidden faces are.
  const geo = worldBox(y.maxX - y.minX - wall, 0.3, y.maxZ - y.minZ - wall, 2.4);
  const index = geo.getIndex();
  if (!index) throw new TypeError('The yard\'s apron has no index'); // reading it threw
  const idx = index.array;
  geo.setIndex([...idx.slice(0, 18), ...idx.slice(24)]);
  geo.clearGroups(); // its six face groups would point past the shorter index
  const slab = new THREE.Mesh(geo, M.concrete);
  slab.position.set(cx, apronTop(heights, farm) - 0.15, cz);
  slab.receiveShadow = true;
  const apron = new THREE.Group(); // in a group of its own, which the village merges (a lone mesh would be removed from the scene by the merge)
  apron.add(slab);
  ctx.root.add(apron);
  ctx.groups.push(apron);
  // At each corner the north and south walls run on to the outside of the corner and the east and west walls stand 2 cm lower, so their copings, which overlap
  // there, are never in one plane: they flickered at every corner when they were (found testing #1204).
  // The east and west walls are laid north to south, which turns their stone's texture the way it has always lain.
  // The runs, the piers and the yard's things stand where the placement list has them (villagePlaces.ts, #1228).
  const walls = new THREE.Group();
  walls.name = 'village-farm-walls';
  for (const run of smallFarmWallRuns(farm)) walls.add(wallRun(ctx, run.sides, wall, run.h));
  ctx.root.add(walls);
  ctx.groups.push(walls);
  const spots = smallFarmYardSpots(farm);
  for (const p of spots.piers) pier(ctx, p.x, p.z, 1.9);
  // The gate, open and tied back to the wall inside: five bars on two ends and a diagonal brace. It hangs on the north pier's inside face at its gateway corner,
  // 12 cm proud of the stone on two iron hinge pins set into it, and swings back along the inside of the wall (it stood loose in the gateway before, then
  // flickered against the pier when its stile sat in the stone: found testing #1204).
  {
    const proud = 0.12;
    const hx = y.minX + 0.3 + proud;
    const hz = gz - half;
    const gy = heights.heightAt(hx, hz);
    const g = new THREE.Group();
    g.position.set(hx, gy, hz);
    g.rotation.y = Math.PI / 2;
    const L = 3.6;
    const bar = (w: number, hh: number, d: number, px: number, py: number, pz = 0): THREE.Mesh => {
      const o = new THREE.Mesh(worldBox(w, hh, d, 0.6), M.timber);
      o.position.set(px, py, pz);
      g.add(o);
      return o;
    };
    for (const py of [0.25, 0.5, 0.75, 1.0, 1.25]) bar(L, 0.08, 0.04, L / 2, py);
    for (const px of [0.05, L - 0.05]) bar(0.1, 1.4, 0.05, px, 0.65);
    bar(0.08, 0.08, 0.05, 0, 0.5).scale.set(1, 1, 1);
    const brace = bar(Math.hypot(L, 1) - 0.2, 0.08, 0.04, L / 2, 0.75);
    brace.rotation.z = Math.atan2(1, L);
    for (const py of [0.3, 1.2]) {
      bar(0.34, 0.06, 0.07, 0.1, py); // the strap along the top and bottom rails
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, proud + 0.04), M.iron); // across to the pier, 3 cm into the stone (local z is outwards from the pier)
      pin.position.set(0.05, py, -(proud + 0.04) / 2 + 0.01);
      g.add(pin);
    }
    ctx.root.add(g);
    ctx.groups.push(g);
  }
  // A stone trough against the north wall with water in it, and its overflow pipe.
  {
    const { x: tx, z: tz } = spots.trough;
    const gy = heights.heightAt(tx, tz);
    const g = new THREE.Group();
    g.position.set(tx, gy, tz);
    const shell = new THREE.Mesh(worldBox(2.2, 0.6, 0.7, 0.8), M.stone);
    shell.position.y = 0.3 - 0.05;
    g.add(shell);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.4), new THREE.MeshStandardMaterial({ color: 0x4d6a6c, roughness: 0.1, metalness: 0.2 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.56;
    g.add(water);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 6), M.lead);
    pipe.position.set(-0.8, 1.0, -0.3);
    g.add(pipe);
    ctx.root.add(g);
    ctx.groups.push(g);
    ctx.fixedBox(tx, gy + 0.3, tz, VILLAGE_SOLID.trough[0], 0.35, VILLAGE_SOLID.trough[1]);
  }
  // Barrels, a stack of pallets and milk churns.
  const barrel = new THREE.MeshStandardMaterial({ map: barrelTexture(), roughness: 0.8 });
  const prop = (build: (g: THREE.Group) => void, x: number, z: number, hh: number, hx: number, hz: number): void => {
    const gy = heights.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, gy, z);
    build(g);
    ctx.root.add(g);
    ctx.groups.push(g);
    ctx.fixedBox(x, gy + hh / 2, z, hx, hh / 2, hz);
  };
  for (const p of spots.barrels) {
    prop((g) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.85, 14), barrel);
      b.position.y = 0.42;
      g.add(b);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 14), M.weathered);
      lid.position.y = 0.86;
      g.add(lid);
    }, p.x, p.z, 0.9, VILLAGE_SOLID.barrel, VILLAGE_SOLID.barrel);
  }
  prop((g) => {
    for (let k = 0; k < 4; k++) {
      for (const dz of [-0.45, 0, 0.45]) {
        const slat = new THREE.Mesh(worldBox(1.2, 0.03, 0.1, 0.6), M.weathered);
        slat.position.set(0, k * 0.14 + 0.1, dz);
        g.add(slat);
      }
      for (const dx of [-0.5, 0, 0.5]) {
        const blk = new THREE.Mesh(worldBox(0.1, 0.1, 1.0, 0.6), M.weathered);
        blk.position.set(dx, k * 0.14 + 0.03, 0);
        g.add(blk);
      }
    }
  }, spots.pallets.x, spots.pallets.z, 0.7, VILLAGE_SOLID.pallets[0], VILLAGE_SOLID.pallets[1]);
  for (const p of spots.churns) {
    prop((g) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.5, 12), M.lead);
      c.position.y = 0.25;
      g.add(c);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.2, 12), M.lead);
      neck.position.y = 0.58;
      g.add(neck);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), M.lead);
      lid.position.y = 0.7;
      g.add(lid);
    }, p.x, p.z, 0.75, VILLAGE_SOLID.churn, VILLAGE_SOLID.churn);
  }
  void random;
}

/** The farm's own pieces: the walled yard and the barn (the farmhouse is `buildHouse`, called with the village's). */
export function buildFarm(ctx: VillageContext): void {
  const farm = ctx.S.v.approach?.farm;
  if (!farm) return;
  buildFarmYard(ctx, farm);
  buildBarn(ctx, ctx.S.laneBuildings.find((b): b is BuildingOf<'barn'> => b.kind === 'barn'), apronTop(ctx.heights, farm));
}
