// The village's houses in their different designs (#543, #819): a thatched cottage, a larger house with a cross-gable, a bungalow, a terrace of three, a stone
// farmhouse, besides the plain pair of storeys `buildCottage` makes. Built with the kit (villageKit.ts) in the house's own frame; the lane's three houses face the
// lane across a front garden with a hedge, a gate and a path, so each has a `frontGarden`. `ctx` is the village's, as in villageBuildings.ts.

import * as THREE from 'three';
import { frameFor, sideFrame, underfoot, mixed, type VillageContext, type BuildingOf } from './villageBuildings.ts';
import { gardenHedges, frontDoorX, FRONT_GARDEN, TERRACE_LIFT, type GardenHedge, type VillageShape } from './village.ts';
import { FOOTWAY } from './laneFootway.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import { shellAndRoof, chimney, windowAt, bayWindow, doorAt, porch, dormer, crossGable, flowerTub, coirMat, bootScraper, type Frame, type KitMaterials } from './villageKit.ts';
import { gateCatchPieces, gateHookPieces, gateLeafPieces, type GatePiece } from './kits/gates.ts';
import { HINGE_OFF, LATCH_GAP } from './gates.ts';
import { frontGardenPosts, gableOf, VILLAGE_SOLID } from './villagePlaces.ts';
import { buildLaneGarden, laneHouseFooting } from './laneGardenProps.ts';

/** What of the village's context a house is built with. */
type HouseContext = Pick<VillageContext, 'root' | 'groups' | 'fixedBox' | 'M'> & { heights: Pick<TerrainHeight, 'heightAt'>, S: Pick<VillageShape, 'gardenDepth'> & Partial<Pick<VillageShape, 'laneWay'>> };

/** A house: a cottage of the street or the lane, or the small farm's farmhouse. */
type House = BuildingOf<'cottage' | 'farmhouse'>;

/** The designs `buildHouse` makes (villagePlaces.ts, which the placement list reads too). */
export { HOUSE_DESIGNS } from './villagePlaces.ts';

/** The height of a point of the house's local (x, z) over its floor, from the ground there: where a path or a hedge stands on a sloping garden. */
function groundAt(ctx: Pick<HouseContext, 'heights'>, f: Frame, lx: number, lz: number): number {
  const p = f.world(lx, lz);
  return ctx.heights.heightAt(p.x, p.z) - f.y0;
}

/** A box standing on the ground at local (x, z), sunk `sink` m so no gap shows on a slope, `h` tall above it. */
function standing(
  ctx: Pick<HouseContext, 'heights'>, f: Frame, w: number, h: number, d: number, mat: THREE.Material, x: number, z: number,
  { sink = 0.3, solid = false, tile = 1 }: { sink?: number, solid?: boolean, tile?: number } = {},
): THREE.Mesh {
  const g = groundAt(ctx, f, x, z);
  const o = f.box(w, h + sink, d, mat, x, g + (h - sink) / 2, z, tile);
  if (solid) f.solid(x, g + (h - sink) / 2, z, w / 2, (h + sink) / 2, d / 2);
  return o;
}

/** m: the shortest piece a hedge on sloping ground is laid in, each end of it at the ground's height there. */
const HEDGE_PIECE = 2;

/** A garden's hedge standing on the ground all along (#1520: the lane falls away from the road by a tenth and more): in pieces end to end, each lying as the ground does, 30 cm down into it. */
function groundHedge(ctx: Pick<HouseContext, 'heights' | 'M'>, f: Frame, p: GardenHedge): void {
  const alongX = p.w > p.d;
  const long = alongX ? p.w : p.d;
  const n = Math.max(1, Math.floor(long / HEDGE_PIECE));
  const tall = (at: number): number => p.h + ((p.front ?? p.h) - p.h) * (at / long + 0.5); // `at` m along from its middle
  for (let k = 0; k < n; k++) {
    const mid = -long / 2 + (long * (k + 0.5)) / n;
    const [x, z, w, d] = alongX ? [p.x + mid, p.z, long / n, p.d] : [p.x, p.z + mid, p.w, long / n];
    const o = f.box(w, p.h + 0.3, d, ctx.M.hedge, x, 0, z, 1);
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [px, pz] = alongX ? [x + pos.getX(i), p.z] : [p.x, z + pos.getZ(i)]; // level across it
      const up = pos.getY(i) > 0 ? tall(mid + (alongX ? pos.getX(i) : pos.getZ(i))) - p.h : 0;
      pos.setY(i, pos.getY(i) + up + (p.h - 0.3) / 2 + groundAt(ctx, f, px, pz));
    }
    const g = groundAt(ctx, f, x, z);
    f.solid(x, g + (tall(mid) - 0.3) / 2, z, w / 2, (tall(mid) + 0.3) / 2, d / 2);
  }
}

/**
 * The front garden of a house on the lane: a hedge across at `depth` m out from the front wall with a timber gate and gateposts opposite the door, and a flagged path
 * from the door to the gate. The hedge's runs are `gardenHedges`' front ones (village.ts), each stopping short of the gate by its posts and at the house's plot.
 */
function frontGarden(ctx: Pick<HouseContext, 'heights' | 'M' | 'S'>, f: Frame, b: House, hedges: GardenHedge[]): void {
  const { M } = ctx;
  const { depth, gap } = FRONT_GARDEN;
  const doorX = frontDoorX(b);
  const z = b.halfZ + depth;
  const posts = frontGardenPosts(b); // where the placement list has them (villagePlaces.ts, #1228)
  for (const p of hedges) if (p.part === 'front') groundHedge(ctx, f, p);
  for (const p of posts.gate) {
    // A gatepost each side of the gap, with a stone cap.
    standing(ctx, f, VILLAGE_SOLID.gatepost, 1.25, VILLAGE_SOLID.gatepost, M.timber, p.x, p.z, { sink: 0.5, solid: true, tile: 0.6 });
    const cap = groundAt(ctx, f, p.x, p.z) + 1.27;
    f.box(0.28, 0.07, 0.28, M.stone, p.x, cap, p.z, 1);
  }
  // The gate, shut and latched between the posts: the gates kit's garden one (#1513), its pales to the lane.
  const gy = groundAt(ctx, f, doorX, z);
  const [face, mats] = [gap - VILLAGE_SOLID.gatepost / 2, { wood: M.timber, iron: M.iron }];
  const hinge = doorX - face + HINGE_OFF;
  const hang = (pieces: readonly GatePiece[], x: number): void => { for (const p of pieces) f.add(p.geo, p.role === 'iron' ? mats.iron : mats.wood, x, gy, z); };
  hang(gateLeafPieces('garden', 2 * face - HINGE_OFF - LATCH_GAP, { latch: -1 }), hinge);
  hang(gateHookPieces('garden', HINGE_OFF), hinge);
  hang(gateCatchPieces('garden', { post: VILLAGE_SOLID.gatepost / 2, side: -1 }), doorX + gap);
  // The path: flagstones from the doorstep to the gate and on over the verge to the lane's footway (#1520), each laid as the ground lies there, the last of them
  // coming up to the footway's own height.
  const from = b.halfZ + 0.8;
  const way = ctx.S.laneWay;
  const to = way ? b.x - way.box.maxX : from + Math.floor((depth - 0.8) / 1.0);
  const flags = Math.round(to - from);
  const long = (to - from) / flags;
  const up = (pz: number): number => (way ? (FOOTWAY.lift - 0.045) * Math.max(0, 1 - (to - pz) / 1.5) : 0);
  for (let k = 0; k < flags; k++) {
    const pz = from + (k + 0.5) * long;
    const reach = (long - 0.02) / 2;
    const [near, far] = [-1, 1].map((s) => groundAt(ctx, f, doorX, pz + s * reach) + up(pz + s * reach));
    const thick = 0.07 + 2 * up(pz); // down to the ground under one that is raised
    const o = f.box(1.1, thick, 2 * reach, M.paving, doorX, (near + far) / 2 + 0.035 - thick / 2, pz, 1);
    o.rotation.set(-Math.atan2(far - near, 2 * reach), ((k * 37) % 7 - 3) * 0.005, 0);
  }
  // A letter box on a post by the gate, the way a house on a road has one.
  const bx = posts.letterbox.x;
  standing(ctx, f, VILLAGE_SOLID.letterbox, 1.1, VILLAGE_SOLID.letterbox, M.timber, bx, posts.letterbox.z, { sink: 0.4, solid: true, tile: 0.6 });
  const by = groundAt(ctx, f, bx, posts.letterbox.z);
  f.box(0.34, 0.26, 0.24, M.red, bx, by + 1.2, posts.letterbox.z, 0.6);
}

/** The hedges down each side and across the back of a garden, as a cottage has (`gardenHedges`' side and back ones, none for the small farm's farmhouse). */
function backGarden(ctx: Pick<HouseContext, 'heights' | 'M'>, f: Frame, hedges: GardenHedge[], sloping = false): void {
  const { M } = ctx;
  for (const p of hedges) {
    if (p.part === 'front') continue;
    if (sloping) {
      groundHedge(ctx, f, p);
      continue;
    }
    f.box(p.w, p.h, p.d, M.hedge, p.x, p.h / 2, p.z, 1);
    f.solid(p.x, 0.75, p.z, p.w / 2, 0.75, p.d / 2);
  }
}

/** Pots of flowers either side of a door at local x, in front of the wall, on `ground`; `index` gives a house its own. */
function doorTubs(ctx: Pick<HouseContext, 'M'>, f: Frame, x: number, front: number, index: number, ground: (x: number, z: number) => number, spread = 1.05): void {
  for (const sx of [-1, 1]) flowerTub(f, ctx.M, { x: x + sx * spread, z: front + 0.55, y: ground(x + sx * spread, front + 0.55), index });
}

/** The back and side windows every house has: two a floor on the back wall, one a floor on each end. */
function plainSides(
  f: Frame, m: KitMaterials, b: { halfX: number, halfZ: number }, { lintel, upper = true, floors = [1.55, 3.45] }: { lintel?: string, upper?: boolean, floors?: number[] } = {},
): void {
  const back = -b.halfZ;
  for (const x of [-b.halfX * 0.55, b.halfX * 0.55]) {
    windowAt(f, m, { x, y: floors[0], w: 0.95, h: 1.2, face: -1, wallZ: back, lintel });
    if (upper) windowAt(f, m, { x, y: floors[1], w: 0.95, h: 1.05, face: -1, wallZ: back, lintel });
  }
  for (const sx of [-1, 1]) {
    const sf = sideFrame(f, b, sx);
    windowAt(sf, m, { x: 0, y: floors[0] + 0.05, w: 0.9, h: 1.1, wallZ: 0, face: 1, lintel });
    if (upper) windowAt(sf, m, { x: 0, y: floors[1], w: 0.9, h: 1.0, wallZ: 0, face: 1, lintel });
  }
}

/**
 * One house of design `b.design` (`HOUSE_DESIGNS`), `index` its place in the village so no two neighbours repeat a number or a flower. The lane's houses (`b.approach`)
 * have a front garden and bins; `b.wall` is 'brick', 'stone' or 'render' (`b.paint`). `yardTop` is the height of the yard's concrete the farmhouse's pots stand on.
 */
export function buildHouse(ctx: HouseContext, b: House, index: number, yardTop?: number): Frame {
  const { M } = ctx;
  const f = frameFor(ctx, b);
  const thatched = b.design === 'thatched';
  const wall = b.wall === 'brick' ? M.brick : b.wall === 'stone' ? M.stone : M.renders[String('paint' in b ? b.paint : undefined)];
  const roof = thatched ? M.thatch : b.wall === 'stone' ? M.slate : M.clay;
  const m = mixed(M, { wall, roof, ridgeCap: roof, brick: b.wall === 'render' ? M.brick : wall });
  const plinthMat = b.wall !== 'brick' ? M.stone : 'approach' in b && b.approach ? M.brick : M.brickDark; // (the lane's falls a metre and more down its slope: #1520)
  const lintel = b.wall === 'brick' ? 'brick' : 'stone';
  const front = b.halfZ;
  const paved = 'approach' in b && b.approach ? 0 : TERRACE_LIFT; // the street's houses have a terrace by the door
  const terrace = underfoot(ctx, f, paved);
  const footing = paved ? { soil: terrace, flags: terrace } : laneHouseFooting(ctx, f, b);
  // What stands out through the front eave, which the gutter stops either side of: a gabled house's cross gable, and a bungalow's lead canopy, which sheds its own rain.
  const wing = gableOf(b);
  const through = b.design === 'gabled' ? { x: wing.x, half: wing.w / 2 } : b.design === 'bungalow' ? { x: frontDoorX(b), half: 0.95 } : null;
  const info = shellAndRoof(f, b, m, { plinthMat, eave: thatched ? 0.6 : b.design === 'bungalow' ? 0.5 : 0.4, verge: thatched ? 0.36 : 0.28, thick: thatched ? 0.3 : 0.1, gutters: !thatched,
    gap: through && [through.x - through.half - 0.03, through.x + through.half + 0.03], ground: yardTop === undefined ? (x, z) => Math.max(terrace(x, z), footing.soil(x, z)) : () => yardTop - f.y0,
  });
  f.solid(0, b.wallHeight / 2, 0, b.halfX, b.wallHeight / 2 + 0.6, b.halfZ);
  const dormers = (xs: number[]): void => xs.forEach((x) => dormer(f, m, { x, b, roofInfo: info, roofMat: roof }));
  let doorX = 0;
  if (b.design === 'thatched') {
    // Low eaves with the upstairs windows tucked into the thatch, a deep porch on the door, a big stone stack on one end and a low one on the other.
    chimney(f, b, m, -b.halfX + 0.9, { pots: 1, rise: 1.4, w: 1.2, d: 0.8, mat: M.stone });
    chimney(f, b, m, b.halfX - 0.9, { pots: 2, rise: 1.2, mat: M.stone });
    for (const x of [-b.halfX * 0.55, b.halfX * 0.55]) windowAt(f, m, { x, y: 1.4, w: 0.95, h: 1.15, face: 1, wallZ: front, lintel, flowers: true, bed: index });
    dormers([-b.halfX * 0.55, b.halfX * 0.55]);
    doorAt(f, m, { x: 0, wallZ: front, face: 1, colour: b.door, number: 3 + index * 2, porch: true });
    porch(f, m, { x: 0, wallZ: front, face: 1, roofMat: M.thatch });
    doorTubs(ctx, f, 0, front, index, footing.flags);
    plainSides(f, m, b, { lintel, floors: [1.4, 3.1] });
  } else if (b.design === 'gabled') {
    // A cross-gable at the front with a bay under it, the door beside it under a porch, windows over the rest, a stack at each end.
    const { x: gx, w: gw, projection } = wing; // where the placement list has it (villagePlaces.ts, #1228)
    doorX = frontDoorX(b); // where village.ts puts the front garden's gate
    crossGable(f, m, { x: gx, w: gw, projection, wallZ: front, wallHeight: b.wallHeight, ridge: b.wallHeight + 1.7, roofMat: roof, mainRidge: b.ridge, roofInfo: info });
    bayWindow(f, m, { x: gx, w: 2.6, depth: 0.55, h: 1.5, base: 0.7, wallZ: front + 1.1 });
    // The upstairs windows stand clear of the porch's roof, which came over the one above the door (found testing #1204).
    windowAt(f, m, { x: gx, y: 3.75, w: 1.0, h: 1.2, face: 1, wallZ: front + 1.1, lintel, flowers: false });
    windowAt(f, m, { x: doorX, y: 3.75, w: 0.95, h: 1.05, face: 1, wallZ: front, lintel });
    windowAt(f, m, { x: b.halfX * 0.05 + 0.2, y: 1.55, w: 0.95, h: 1.2, face: 1, wallZ: front, lintel });
    doorAt(f, m, { x: doorX, wallZ: front, face: 1, colour: b.door, number: 3 + index * 2, fanlight: true, porch: true });
    porch(f, m, { x: doorX, wallZ: front, face: 1, roofMat: roof });
    doorTubs(ctx, f, doorX, front, index, footing.flags);
    for (const sx of [-1, 1]) chimney(f, b, m, sx * (b.halfX - 0.9), { pots: 3, rise: 1.4, w: 1.05, d: 0.75 });
    plainSides(f, m, b, { lintel });
  } else if (b.design === 'bungalow') {
    // One storey under a low hipped-looking roof: a wide picture window, a smaller one and the door under a flat canopy, one stack.
    doorX = frontDoorX(b) + 0.5; // the canopy's middle: the door itself is half a metre left of it, where village.ts puts the gate
    windowAt(f, m, { x: -b.halfX * 0.38, y: 1.4, w: 2.2, h: 1.25, face: 1, wallZ: front, lintel, shutters: null, flowers: index % 2 === 0, bed: index });
    windowAt(f, m, { x: -b.halfX * 0.85 + 0.3, y: 1.4, w: 0.9, h: 1.2, face: 1, wallZ: front, lintel });
    windowAt(f, m, { x: b.halfX * 0.78, y: 1.4, w: 0.9, h: 1.2, face: 1, wallZ: front, lintel });
    doorAt(f, m, { x: doorX - 0.5, w: 0.95, h: 2.05, wallZ: front, face: 1, colour: b.door, number: 3 + index * 2, lamp: true });
    const canopy = f.box(1.9, 0.07, 1.0, M.lead, doorX - 0.5, 2.5, front + 0.5, 1);
    canopy.rotation.x = 0.06;
    for (const sx of [-1, 1]) f.box(0.09, 2.45, 0.09, M.paint, doorX - 0.5 + sx * 0.85, 1.22, front + 0.95, 0.6);
    chimney(f, b, m, b.halfX * 0.3, { pots: 2, rise: 1.0, w: 0.9, d: 0.7 });
    doorTubs(ctx, f, doorX - 0.5, front, index, footing.flags, 1.3);
    plainSides(f, m, b, { lintel, upper: false, floors: [1.4, 3] });
    doorX -= 0.5;
  } else if (b.design === 'terrace') {
    // Three houses in a row sharing their walls: three doors in three colours, a window each side of each, party-wall stacks, a hood on one, a step each.
    const third = b.halfX * 2 / 3;
    const doors = ('doors' in b ? b.doors : undefined) ?? [b.door, b.door, b.door];
    for (let h = 0; h < 3; h++) {
      const x0 = -b.halfX + third * (h + 0.5);
      windowAt(f, m, { x: x0 - 1.6, y: 1.5, w: 0.95, h: 1.2, face: 1, wallZ: front, lintel, flowers: true, bed: index + h });
      windowAt(f, m, { x: x0 - 1.6, y: 3.4, w: 0.95, h: 1.05, face: 1, wallZ: front, lintel });
      windowAt(f, m, { x: x0 + 1.5, y: 3.4, w: 0.95, h: 1.05, face: 1, wallZ: front, lintel });
      doorAt(f, m, { x: x0 + 1.5, w: 0.95, wallZ: front, face: 1, colour: doors[h], number: 5 + h * 2 + index * 6, fanlight: h === 2, lamp: h !== 1 });
      if (h === 1) {
        const hood = f.box(1.5, 0.07, 0.8, M.slate, x0 + 1.5, 2.6, front + 0.4, 1);
        hood.rotation.x = 0.35;
        for (const sx of [-1, 1]) f.box(0.07, 0.5, 0.07, M.iron, x0 + 1.5 + sx * 0.6, 2.35, front + 0.35, 0.6);
      }
      for (const dy of [-1, 1]) windowAt(f, m, { x: x0 + dy * 1.55, y: 1.55, w: 0.95, h: 1.2, face: -1, wallZ: -front, lintel });
      windowAt(f, m, { x: x0, y: 3.45, w: 0.95, h: 1.05, face: -1, wallZ: -front, lintel });
    }
    for (const x of [-b.halfX + 0.9, -third / 2, third / 2, b.halfX - 0.9]) chimney(f, b, m, x, { pots: 2, rise: 1.2, w: 0.95, d: 0.7 });
    for (const sx of [-1, 1]) {
      const sf = sideFrame(f, b, sx);
      windowAt(sf, m, { x: 0, y: 1.55, w: 0.9, h: 1.1, wallZ: 0, face: 1, lintel });
      windowAt(sf, m, { x: 0, y: 3.45, w: 0.9, h: 1.0, wallZ: 0, face: 1, lintel });
    }
  } else {
    // The farmhouse: five bays of sash windows, the door in the middle under a stone-framed porch, big stacks at each end, a lamp over the door, a boot scraper.
    for (const x of [-4.4, -2.2, 2.2, 4.4]) {
      windowAt(f, m, { x, y: 1.6, w: 1.0, h: 1.25, face: 1, wallZ: front, lintel, flowers: x === 2.2, bed: index });
      windowAt(f, m, { x, y: 3.55, w: 1.0, h: 1.1, face: 1, wallZ: front, lintel });
    }
    windowAt(f, m, { x: 0, y: 3.55, w: 1.0, h: 1.1, face: 1, wallZ: front, lintel });
    doorAt(f, m, { x: 0, w: 1.0, h: 2.1, wallZ: front, face: 1, colour: b.door, number: null, fanlight: true, porch: true });
    porch(f, m, { x: 0, wallZ: front, face: 1, rise: 0.42, roofMat: roof }); // its ridge under the middle window's cill, which it ran up through (#1511)
    // A half barrel one side of the door, a pot and a smaller one the other; a mat on the step and a scraper on the way to it. All of it but the mat on the yard.
    const y = yardTop === undefined ? groundAt(ctx, f, 0, front + 0.8) : yardTop - f.y0;
    flowerTub(f, M, { x: -1.3, z: front + 0.8, y, kind: 'barrel', index });
    flowerTub(f, M, { x: 1.12, z: front + 0.75, y, index: index + 1 });
    flowerTub(f, M, { x: 1.48, z: front + 0.92, y, kind: 'small', index: index + 3 });
    coirMat(f, m, 0, front + 0.35);
    bootScraper(f, m, -0.5, front + 0.8, y);
    for (const sx of [-1, 1]) chimney(f, b, m, sx * (b.halfX - 0.9), { pots: 3, rise: 1.5, w: 1.2, d: 0.85 });
    dormers([-3.3, 3.3]);
    plainSides(f, m, b, { lintel });
  }
  const hedges = gardenHedges(b, ctx.S.gardenDepth(b));
  backGarden(ctx, f, hedges, 'approach' in b && b.approach);
  if ('approach' in b && b.approach && b.design !== 'farmhouse') {
    frontGarden(ctx, f, b, hedges);
    buildLaneGarden(ctx, f, b);
  }
  return f;
}
