// The village's buildings (world/villageProps.ts): the cottages, the pub with its hanging sign and beer garden, the shop you can walk into, and the
// garage with its pumps. Each is built in its own frame with the kit (villageKit.ts); `ctx` carries the materials, the ground, the colliders and the
// things the game needs back (the pump and counter proxies, and what glows at night).

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import { barrelTexture } from './neighbourTextures.ts';
import { buildVehicleBody } from '../vehicle/vehicleBodies.ts';
import { PARKED_SIZES } from './neighbourFarm.ts';
import { MOT_BAY, forecourtMarkings, gardenHedges, CAR_PARK_LIFT, FORECOURT_LIFT, APRON_LIFT, TERRACE_LIFT } from './village.ts';
import { Frame, shellAndRoof, chimney, louvre, windowAt, bayWindow, doorAt, porch, dormer, gableGeometry, eavesGutter, downpipe, flowerClump, flowerTub } from './villageKit.ts';
import { cladMaterial, feltMaterial } from './kits/timber.ts';
import { renderWeatherMaterial } from './kits/walls.ts';
import { tiledUVs } from './kits/workshop.ts';
import { forecourtSlab } from './garageCornerProps.ts';
import { hoseGeometry } from './kits/cables.ts';
import type { VillageShape, GardenHouse } from './village.ts';
import { overFrom, type VillageMaterials } from './villageMaterials.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import type { FixedBox } from './buildContext.ts';
import { skipDraws, streamFor } from './propStreams.ts';
import { stream } from '../core/random.ts';
import type { Random } from '../core/saveData.ts';
import type { ShopItem, GaragePart } from './villageShop.ts';

/** A building of the village's street or the lane's approach (village.ts). */
export type VillageBuilding = VillageShape['buildings'][number] | VillageShape['laneBuildings'][number];

/** A building of one kind, or the kinds given. */
export type BuildingOf<K extends VillageBuilding['kind']> = Extract<VillageBuilding, { kind: K }>;

/** Something in the village to look at and press E on: its id and the invisible box round it. */
export interface VillageProxy<I extends string = string> { id: I; mesh: THREE.Mesh }

/** A pump on the garage's forecourt, to fill up at. */
export interface PumpProxy extends VillageProxy { fuel: 'petrol' | 'diesel'; grade: string; x: number; z: number }

/** What the village's builders share (villageProps.ts `buildVillage`): where they build, the shape, the materials, and the lists they add to. */
export interface VillageContext {
  root: THREE.Object3D;
  S: VillageShape;
  M: VillageMaterials;
  heights: TerrainHeight;
  fixedBox: FixedBox;
  random: Random;
  tarmac: THREE.Texture;
  groups: THREE.Object3D[];
  night: { mat: THREE.MeshStandardMaterial, strength: number }[];
  shopProxies: VillageProxy<ShopItem>[];
  partProxies: VillageProxy<GaragePart>[];
  pumpProxies: PumpProxy[];
  /** Every lamp post and road sign in one group, so the street's lot merge into a mesh or two a material. */
  furniture: THREE.Group;
  /** A group of its own in the village's root, `y` up, for a builder's pieces. */
  rootGroup: (name: string, y?: number) => THREE.Group;
  motProxy?: VillageProxy;
  motBay?: { x: number, z: number, yaw: number };
}

/** What a cottage reads of the village's context: the lane's pair are built with one of their own (laneFittingsProps.ts). */
export type CottageContext = Pick<VillageContext, 'M' | 'heights' | 'root' | 'groups' | 'fixedBox'> & { S: { gardenDepth(b: GardenHouse): number } };

/** A cottage's plan: where it stands, its size, its walls and its door's paint. */
export interface CottagePlan extends GardenHouse {
  id: string; yaw: number; wallHeight: number; ridge: number; wall: string; door?: string | object; paint?: string;
}

/** `a` with the keys of `b` laid over it: a building's own materials over the village's. */
export function mixed<A extends object, B extends object>(a: A, b: B): Omit<A, keyof B> & B {
  return { ...a, ...b };
}
import { fasciaTexture, pubSignTexture, shopInteriorTexture, awningTexture, chalkBoardTexture, rollerDoorTexture, pumpFaceTexture, partPacketTexture, pumpSideTexture, pumpHeaderTexture, bollardTexture, priceBoardTexture, carParkTexture, noticeTexture, bladeSignTexture } from './villageTextures.ts';
import { paneBox } from './villageWindows.ts';
import { MOUTH_KERB } from './garageCorner.ts';
import { badgeSymbol, bayLines, carParkGiveWay, carParkMouth, BADGE } from './carPark.ts';
import { raisedPaint, topOf } from './roadMesh.ts';
import { carParkBays, carParkSpots, CAR_PARK_KINDS, cottageShed, pubParts, shopFittings, shopParts, garageParts, forecourtParts, CANOPY, VILLAGE_SOLID } from './villagePlaces.ts';

/** A frame for building `b`: a group at its position turned to the road, standing on the (levelled) ground. */
export function frameFor(ctx: Pick<VillageContext, 'root' | 'groups' | 'fixedBox'> & { heights: Pick<TerrainHeight, 'heightAt'> }, b: { id: string, x: number, z: number, yaw: number }): Frame {
  const group = new THREE.Group();
  group.name = `village-${b.id}`;
  const y0 = ctx.heights.heightAt(b.x, b.z);
  group.position.set(b.x, y0, b.z);
  group.rotation.y = b.yaw;
  ctx.root.add(group);
  ctx.groups.push(group);
  return new Frame({ group, x: b.x, z: b.z, yaw: b.yaw, y0, fixedBox: ctx.fixedBox });
}

/** The height over building `f`'s floor of what lies round its walls at a local (x, z): the ground there, with paving `lift` m over it along the front. */
export function underfoot(ctx: { heights: Pick<TerrainHeight, 'heightAt'> }, f: Frame, lift = 0): (x: number, z: number) => number {
  return (x, z) => {
    const p = f.world(x, z);
    return ctx.heights.heightAt(p.x, p.z) - f.y0 + (z > 0 ? lift : 0);
  };
}

/** A frame for a wall at the end of a building (sx = +1 east, -1 west): local +z points out from the wall, local x runs along it. */
export function sideFrame(f: Frame, b: { halfX: number }, sx: number): Frame {
  const group = new THREE.Group();
  group.position.set(sx * b.halfX, 0, 0);
  group.rotation.y = (sx * Math.PI) / 2;
  f.group.add(group);
  return new Frame({ group, x: f.x, z: f.z, yaw: f.yaw, y0: f.y0, fixedBox: f.fixedBox });
}

/** A lit sign material: the painted texture, glowing a little at night. */
export function signMaterial(ctx: Pick<VillageContext, 'night'>, tex: THREE.Texture, strength = 0.35): THREE.MeshStandardMaterial {
  const mat = overFrom(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 }), 3);
  ctx.night.push({ mat, strength });
  return mat;
}

/** A painted board `w` by `h` on the wall facing `face` at (x, y), on a dark backing. */
export function signBoard(
  ctx: Pick<VillageContext, 'M' | 'night'>, f: Frame, tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, face = 1, strength = 0.35,
): THREE.Mesh {
  const { M } = ctx;
  f.box(w + 0.14, h + 0.14, 0.08, M.paintDark, x, y, z + face * 0.02, 0.6);
  const plane = f.add(new THREE.PlaneGeometry(w, h), signMaterial(ctx, tex, strength), x, y, z + face * 0.065);
  if (face < 0) plane.rotation.y = Math.PI;
  return plane;
}


// Cottages --------------------------------------------------------------------------------------------------------------------------------

/**
 * One cottage, in the village (a solid block of wall, which you cannot see into) or `hollow` (#687, the lane's pair: the walls and the garden shed are thin
 * panels round an empty shell, so nothing is a solid block).
 */
export function buildCottage(ctx: CottageContext, b: CottagePlan, index: number, { hollow = false }: { hollow?: boolean } = {}): Frame {
  const { M } = ctx;
  const f = frameFor(ctx, b);
  const wall = b.wall === 'brick' ? M.brick : b.wall === 'stone' ? M.stone : M.renders[String(b.paint)];
  const roof = b.wall === 'stone' ? M.slate : M.clay;
  const m = mixed(M, { wall, roof, ridgeCap: roof });
  const plinthMat = b.wall === 'brick' ? M.brickDark : M.stone;
  shellAndRoof(f, b, m, { plinthMat, solidWalls: !hollow, ground: underfoot(ctx, f, hollow ? 0 : TERRACE_LIFT) });
  if (hollow) {
    // Four walls 0.3 m thick (a plinth course under each), sunk 1.1 m as the ground falls 0.87 m below the south one's floor at its back corner (#1513), the floor and a ceiling, round a hollow house.
    const wH = b.wallHeight;
    const t = 0.3;
    const sunk = 1.1;
    for (const sz of [-1, 1]) {
      f.box(b.halfX * 2, wH + sunk, t, m.wall, 0, (wH - sunk) / 2, sz * (b.halfZ - t / 2), 1.2);
      f.box(b.halfX * 2 + 0.08, 0.5 + sunk, t + 0.08, plinthMat, 0, (0.5 - sunk) / 2, sz * (b.halfZ - t / 2), 1);
    }
    for (const sx of [-1, 1]) {
      f.box(t, wH + sunk, b.halfZ * 2 - 2 * t, m.wall, sx * (b.halfX - t / 2), (wH - sunk) / 2, 0, 1.2);
      f.box(t + 0.08, 0.5 + sunk, b.halfZ * 2 - 2 * t, plinthMat, sx * (b.halfX - t / 2), (0.5 - sunk) / 2, 0, 1);
    }
    f.box(b.halfX * 2 - 2 * t, 0.12, b.halfZ * 2 - 2 * t, M.weathered, 0, 0.02, 0, 1.2); // the floor
    f.box(b.halfX * 2 - 2 * t, 0.12, b.halfZ * 2 - 2 * t, m.wall, 0, wH - 0.2, 0, 1.2); // the ceiling under the roof
  }
  if (!hollow) f.solid(0, b.wallHeight / 2, 0, b.halfX, b.wallHeight / 2 + 0.6, b.halfZ);
  const stackMat = b.wall === 'render' ? M.brick : wall;
  chimney(f, b, mixed(m, { brick: stackMat }), -b.halfX + 0.9, { pots: 2 });
  chimney(f, b, mixed(m, { brick: stackMat }), b.halfX - 0.9, { pots: 1 + (index % 2) });
  const lintel = b.wall === 'brick' ? 'brick' : 'stone';
  const front = b.halfZ;
  const back = -b.halfZ;
  const win = (x: number, y: number, z: number, face: number, h = 1.2, opts: Partial<Parameters<typeof windowAt>[2]> = {}): void => windowAt(f, m, { x, y, h, w: 0.95, face, wallZ: z, lintel, ...opts });
  const shut = index % 2 === 0 ? M.paintDark : null;
  for (const x of [-2.4, 2.4]) {
    win(x, 1.55, front, 1, 1.2, { shutters: shut, flowers: index % 3 === 0, bed: index });
    win(x, 3.45, front, 1, 1.05, { shutters: shut });
    win(x, 1.55, back, -1);
    win(x, 3.45, back, -1, 1.05);
  }
  win(0, 3.45, front, 1, 1.05, { shutters: shut });
  win(0, 3.45, back, -1, 1.05);
  doorAt(f, m, { x: 0, wallZ: front, face: 1, colour: b.door, number: 3 + index * 2, fanlight: index % 2 === 1, porch: index % 2 === 0 }); // a porch stands over the others
  if (index % 2 === 0) porch(f, m, { x: 0, wallZ: front, face: 1, rise: 0.34, roofMat: roof }); // under the middle window's cill
  // The side walls: a window each, and an outside tap and a water butt on the one.
  for (const sx of [-1, 1]) {
    const sf = sideFrame(f, b, sx);
    windowAt(sf, m, { x: 0, y: 1.6, w: 0.9, h: 1.1, wallZ: 0, face: 1, lintel });
    windowAt(sf, m, { x: 0, y: 3.45, w: 0.9, h: 1.0, wallZ: 0, face: 1, lintel });
  }
  // Tubs of flowers by the door.
  for (const sx of [-1, 1]) {
    const at = f.world(sx * 1.05, front + 0.55);
    flowerTub(f, M, { x: sx * 1.05, z: front + 0.55, y: ctx.heights.heightAt(at.x, at.z) - f.y0 + (hollow ? 0 : TERRACE_LIFT), index }); // on the street's terrace, or the lane's grass
  }
  if (!hollow) return f; // a street cottage's garden, its hedges, its bins and its shed are streetGardenProps.ts's (#1528)
  // The lane's pair: a hedge down each side and across the back, for a garden, no deeper than the village's wall leaves room for.
  // The back hedge is a touch taller and wider than the sides, so their tops and ends never share a plane (`gardenHedges`, which farmPlacement.js lists).
  const depth = ctx.S.gardenDepth(b);
  const root = 1.6; // m down into the ground, which falls away behind them (their colliders stay as they are)
  for (const p of gardenHedges(b, depth)) {
    f.box(p.w, p.h + root, p.d, M.hedge, p.x, (p.h - root) / 2, p.z, 1);
    f.solid(p.x, 0.75, p.z, p.w / 2, 0.75, p.d / 2);
  }
  // A shed out the back, where the garden is deep enough.
  const shed = cottageShed(b, depth); // where the placement list has it (villagePlaces.ts, #1228)
  if (shed) {
    gardenShed(f, M, shed.x, shed.z);
    f.box(2.4, 1.2, 1.9, M.stone, shed.x, -0.602, shed.z, 0.8); // on a stone base, as the ground falls away under them
  }
  return f;
}

/**
 * A cottage's garden shed (#1358), after a 7 by 5 ft overlap apex shed, round a hollow (never a solid block, #819) in the box its collider
 * keeps, 2.2 by 1.7 m: weathered overlap boards on the walls with battens at the corners, a felted apex roof with barge boards and a finial
 * at each gable, a ledged and braced door on its inner end with T hinges, a hasp and a turn button, and a small window on the side facing
 * the house. Its stuff is the timber kit's cladding and felt, so the village's random draws nothing more.
 */
export function gardenShed(f: Frame, M: VillageMaterials, x: number, z: number): void {
  const clad = cladMaterial();
  const felt = feltMaterial();
  const eave = 1.85;
  const ridge = 2.3;
  const hz = 0.82; // the long sides' middles
  const hx = 1.07; // the ends' middles
  for (const sz of [-1, 1]) f.box(2.2, eave, 0.06, clad, x, eave / 2, z + sz * hz, 1);
  for (const sx of [-1, 1]) {
    f.box(0.06, eave, 1.58, clad, x + sx * hx, eave / 2, z, 1);
    f.add(gableGeometry(1.7, ridge - eave, 0.06, 1), clad, x + sx * hx, eave, z); // the gable's triangle over it
    for (const sz of [-1, 1]) f.box(0.05, eave - 0.004, 0.05, clad, x + sx * 1.11, eave / 2 + 0.002, z + sz * 0.86, 1); // the corner battens
  }
  f.box(2.1, 0.06, 1.58, clad, x, 0.035, z, 1); // the floor, its underside clear of the walls' feet
  // The roof: a felted slope each side from the ridge out past the eaves, the ridge capped, a barge board under each gable's edge and a finial.
  const pitch = Math.atan2(ridge - eave, hz);
  const run = hz + 0.14;
  const slope = run / Math.cos(pitch);
  for (const sz of [-1, 1]) {
    const more = sz > 0 ? 0.02 : 0; // the slopes meet under the cap, one a touch longer so their ends never share a plane
    const slab = f.box(2.5, 0.04, slope + more, felt, x, ridge + 0.02 - (run / 2) * Math.tan(pitch), z + sz * (run / 2 + more / 2), 1);
    slab.rotation.x = sz * pitch;
    for (const sx of [-1, 1]) {
      // Its face 6 mm inside the felt's edge, so the two never share a plane.
      const barge = f.box(0.025, 0.14, slope, clad, x + sx * 1.231, ridge - 0.07 - (run / 2) * Math.tan(pitch), z + sz * (run / 2), 1);
      barge.rotation.x = sz * pitch;
    }
  }
  // The ridge capped with a strip of felt laid down each slope from just over the ridge, so it lies on the felt and no light shows under it.
  for (const sz of [-1, 1]) {
    const th = sz * pitch;
    const more = sz > 0 ? 0.02 : 0;
    const lz = -sz * ((slope + more) / 2 - 0.04); // along the slab, from its middle to the strip's
    const ly = 0.031; // and out from it, onto its top
    const cap = f.box(sz > 0 ? 2.54 : 2.56, 0.02, 0.1, felt, x, ridge + 0.02 - (run / 2) * Math.tan(pitch) + ly * Math.cos(th) - lz * Math.sin(th),
      z + sz * (run / 2 + more / 2) + ly * Math.sin(th) + lz * Math.cos(th), 1);
    cap.rotation.x = th;
  }
  for (const sx of [-1, 1]) f.box(0.045, 0.3, 0.05, clad, x + sx * 1.235, ridge - 0.02, z, 1); // the finials, just inside the cap's ends
  // The door on the inner end, its boards upright, the Z of ledges and braces on its face, T hinges on the window's side.
  const face = x - hx - 0.03; // the end's outer face
  f.add(worldBox(0.03, 0.72, 1.72, 1).rotateX(Math.PI / 2), clad, face - 0.015, 0.92, z);
  for (const y of [0.28, 0.9, 1.52]) f.box(0.025, 0.1, 0.62, clad, face - 0.043, y, z, 1); // the ledges, the braces 4.5 mm prouder over them
  for (const [y0, y1] of [[0.28, 0.9], [0.9, 1.52]]) {
    const brace = f.box(0.025, 0.09, Math.hypot(y1 - y0, 0.5), clad, face - 0.0475, (y0 + y1) / 2, z, 1);
    brace.rotation.x = -Math.atan2(y1 - y0, 0.5);
  }
  for (const y of [0.28, 1.52]) f.box(0.01, 0.035, 0.34, M.iron, face - 0.064, y, z + 0.2, 1); // the T hinges, over the braces' ends
  f.box(0.012, 0.035, 0.16, M.iron, face - 0.038, 1.0, z - 0.3, 1); // the hasp over its staple, clear of the frame's face
  f.box(0.03, 0.024, 0.03, M.iron, face - 0.058, 1.0, z - 0.33, 1);
  f.box(0.02, 0.035, 0.08, clad, face - 0.05, 1.5, z - 0.38, 1); // the turn button, screwed to the frame's face and turned across the door's edge
  for (const sz of [-1, 1]) f.box(0.04, 1.8, 0.05, clad, face - 0.02, 0.9, z + sz * 0.385, 1); // the frame
  // The window on the side facing the house: the village's glass, its glazing bars once across the pane, in a frame with a cill under it.
  const wz = z + hz + 0.03;
  f.add(paneBox(0.6, 0.42, 0.012, 3), M.glass, x + 0.3, 1.35, wz + 0.004);
  for (const sy of [-1, 1]) f.box(0.7, 0.05, 0.03, clad, x + 0.3, 1.35 + sy * 0.235, wz + 0.015, 1);
  for (const sx of [-1, 1]) f.box(0.05, 0.42, 0.03, clad, x + 0.3 + sx * 0.325, 1.35, wz + 0.015, 1);
  f.box(0.03, 0.42, 0.016, clad, x + 0.3, 1.35, wz + 0.016, 1); // the glazing bar
  f.box(0.78, 0.03, 0.07, clad, x + 0.3, 1.09, wz + 0.035, 1);
}

/**
 * What dresses the pub's kitchen extension (#1358), after the single-storey rendered rear extensions in planning drawings: a brick plinth at the
 * foot of its walls, a fascia with a lead drip round its flat roof, a gutter along the back and a downpipe from it to the ground with a swan
 * neck to the wall, the kitchen's window with its cill, a back door, and the render's weather streaked down from the drip and green at its foot.
 * Nothing here is solid: the extension keeps its one collider.
 */
export function kitchenDressing(f: Frame, m: Parameters<typeof windowAt>[1], M: VillageMaterials, back: number, ground: (x: number, z: number) => number = () => 0): void {
  const outer = back - 3.0; // the back wall's outer face
  f.box(6.43, 0.65, 0.33, M.brick, 0, 0.125, back - 2.875, 1); // the plinth, sunk 0.2 m, its back run between the sides' so no faces share
  for (const sx of [-1, 1]) f.box(0.32, 0.65, 3.04, M.brick, sx * 3.375, 0.125, back - 1.52, 1);
  f.box(7.44, 0.24, 0.025, M.fascia, 0, 3.23, back - 3.2125, 0.6); // the fascia round the roof's three open edges
  for (const sx of [-1, 1]) f.box(0.025, 0.24, 3.4, M.fascia, sx * 3.7125, 3.23, back - 1.5, 0.6);
  f.box(7.5, 0.04, 0.06, M.lead, 0, 3.36, back - 3.215, 1); // the drip trim along its top
  for (const sx of [-1, 1]) f.box(0.06, 0.035, 3.39, M.lead, sx * 3.715, 3.3575, back - 1.505, 1);
  const eaves = { y: 3.18, fascia: back - 3.225, under: 3.11, wall: outer };
  const px = 3.2; // the downpipe, at the east corner
  eavesGutter(f, M, eaves, -3.65, 3.65, [px]);
  downpipe(f, M, eaves, px, ground(px, outer - 0.25));
  windowAt(f, m, { x: -1.6, y: 1.65, w: 1.2, h: 0.9, wallZ: outer, face: -1 });
  // The kitchen's back door, not a front door (#1358's recheck): half glazed in a plain frame, a lever handle on a back plate and a steel kick
  // plate, a concrete step and a bulkhead light over it, and no knocker or letterbox, as a back door has none.
  const dx = 1.9;
  const dw = 0.9;
  const dh = 2.0;
  f.box(dw + 0.16, dh + 0.08, 0.1, m.paint, dx, (dh + 0.08) / 2, outer - 0.04, 0.6); // the frame
  f.add(worldBox(dw, dh - 0.01, 0.06, dw, dh), m.doors['#7a1f2b'], dx, dh / 2 + 0.005, outer - 0.08); // clear of the step
  f.add(paneBox(dw - 0.26, 0.72, 0.004, 1), M.glass, dx, 1.48, outer - 0.112); // the glazed upper half
  for (const sy of [-1, 1]) f.box(dw - 0.2, 0.03, 0.02, m.paint, dx, 1.48 + sy * 0.375, outer - 0.12, 0.6); // its beads
  for (const sx of [-1, 1]) f.box(0.03, 0.72, 0.022, m.paint, dx + sx * (dw / 2 - 0.115), 1.48, outer - 0.121, 0.6); // between the top and foot beads
  f.box(dw - 0.1, 0.22, 0.004, M.iron, dx, 0.13, outer - 0.112, 1); // the kick plate
  f.box(0.04, 0.18, 0.008, M.iron, dx + dw / 2 - 0.1, 1.0, outer - 0.114, 1); // the handle's back plate
  f.box(0.13, 0.022, 0.022, M.iron, dx + dw / 2 - 0.15, 1.04, outer - 0.129, 1); // its lever on the plate, turned towards the hinge side
  f.box(dw + 0.4, 0.15, 0.3, m.stone, dx, 0.06, outer - 0.2, 1); // the step, its foot in the ground
  f.add(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10).rotateX(Math.PI / 2), m.lampGlow, dx, dh + 0.3, outer - 0.03); // the bulkhead light
  // The render's weather, a plane a few millimetres off each outside face from the plinth's top to the roof, its u in 2 m tiles.
  const weather = renderWeatherMaterial();
  const sheet = (w: number): THREE.PlaneGeometry => tiledUVs(new THREE.PlaneGeometry(w, 2.55), w / 2, 1);
  f.add(sheet(7.0).rotateY(Math.PI), weather, 0, 1.725, outer - 0.004);
  for (const sx of [-1, 1]) f.add(sheet(3.0).rotateY(sx * Math.PI / 2), weather, sx * (3.5 + 0.004), 1.725, back - 1.5);
}

// The pub -------------------------------------------------------------------------------------------------------------------------------

/**
 * A picnic table at the world position, its long side along x: five top planks on two bearers, a bench plank each side on its own bearers, and at each end an A of two
 * splayed legs that run from the ground up to the table's bearer, crossing and bolted to the bench bearers, with a brace between them. Every plank lies along its length
 * with its grain, and the two benches are mirrors of each other.
 */
export function picnicTable(ctx: Pick<VillageContext, 'M' | 'heights' | 'root' | 'groups' | 'fixedBox'>, x: number, z: number, parasol: THREE.Material | null = null): THREE.Group {
  const { M } = ctx;
  const y = ctx.heights.heightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number, mat: THREE.Material = M.timber): THREE.Mesh => {
    const o = new THREE.Mesh(worldBox(w, h, d, 0.6), mat);
    o.position.set(px, py, pz);
    g.add(o);
    return o;
  };
  const L = 1.9;
  for (let k = -2; k <= 2; k++) box(L, 0.045, 0.14, 0, 0.77, k * 0.155); // the table top
  for (const sz of [-1, 1]) {
    box(L, 0.04, 0.27, 0, 0.47, sz * 0.7); // the bench
    for (const sx of [-1, 1]) {
      box(0.06, 0.06, 1.7, sx * 0.72, 0.43, 0); // the bench bearers: one under both benches at each end, so they are tied together
      box(0.06, 0.06, 0.07, sx * 0.72, 0.43, sz * 0.7, M.iron); // the bolt through the bench
      // The leg: from the ground at the bench's outer side up to the table bearer, its top toward the middle.
      const run = 0.62;
      const rise = 0.77;
      const leg = box(0.06, Math.hypot(run, rise) + 0.04, 0.06, sx * 0.72, rise / 2 + 0.01, sz * (0.84 - run / 2));
      leg.rotation.x = -sz * Math.atan2(run, rise);
    }
  }
  for (const sx of [-1, 1]) {
    box(0.06, 0.06, 1.16, sx * 0.72, 0.73, 0); // the table's bearer, under the top
    box(0.05, 0.05, 0.8, sx * 0.72, 0.2, 0); // the brace low between the legs
  }
  if (parasol) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 6), M.iron);
    pole.position.set(0, 1.1, 0);
    g.add(pole);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.4, 8, 1, true), parasol);
    cone.position.set(0, 2.2, 0);
    g.add(cone);
  }
  ctx.root.add(g);
  ctx.groups.push(g);
  ctx.fixedBox(x, y + 0.45, z, VILLAGE_SOLID.picnic[0], 0.45, VILLAGE_SOLID.picnic[1]);
  return g;
}

/** A hanging inn sign: a wrought-iron arm with a scroll, from the wall at local (x, y, wallZ), the board swinging on two chains. */
function hangingSign(ctx: VillageContext, f: Frame, tex: THREE.Texture, x: number, y: number, wallZ: number): void {
  const { M } = ctx;
  const arm = 1.45;
  f.box(0.1, 0.5, 0.1, M.iron, x, y - 0.1, wallZ + 0.05, 0.6); // the wall plate
  f.box(0.06, 0.06, arm + 0.05, M.iron, x, y, wallZ + arm / 2, 0.6); // the arm
  // A scroll under the arm: a quarter circle from the wall to the arm.
  const sc = f.add(new THREE.TorusGeometry(0.4, 0.022, 6, 14, Math.PI / 2), M.iron, x, y - 0.4, wallZ + 0.4);
  sc.rotation.y = Math.PI / 2;
  sc.rotation.z = 0;
  f.add(new THREE.SphereGeometry(0.05, 8, 6), M.iron, x, y + 0.04, wallZ + arm); // the finial
  // The board hangs flat to the street (its faces look along the wall), on two short chains.
  const bw = 0.95;
  const bh = 1.25;
  const cy = y - 0.18 - bh / 2;
  const z = wallZ + arm * 0.62;
  for (const dz of [-0.35, 0.35]) f.add(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4), M.iron, x, y - 0.1, z + dz);
  f.box(0.06, bh + 0.1, bw + 0.1, M.timber, x, cy, z, 0.6);
  const mat = signMaterial(ctx, tex, 0.25);
  for (const s of [-1, 1]) {
    const p = f.add(new THREE.PlaneGeometry(bw, bh), mat, x + s * 0.032, cy, z);
    p.rotation.y = (s * Math.PI) / 2;
  }
  f.add(new THREE.BoxGeometry(0.08, 0.05, bw + 0.14), M.brass, x, cy + bh / 2 + 0.07, z);
}

export function buildPub(ctx: VillageContext, b: BuildingOf<'pub'> | undefined): Frame {
  if (!b) throw new TypeError('the village has no pub'); // framing it threw
  const { M, S, random } = ctx;
  const f = frameFor(ctx, b);
  const m = mixed(M, { wall: M.renders['#ece5d0'], roof: M.slate, ridgeCap: M.slate });
  const info = shellAndRoof(f, b, m, { plinthMat: M.brick, plinth: 0.85, ground: underfoot(ctx, f, TERRACE_LIFT) });
  f.solid(0, b.wallHeight / 2, 0, b.halfX, b.wallHeight / 2 + 0.6, b.halfZ);
  const front = b.halfZ;
  const back = -b.halfZ;
  // Chimneys on the gables and one on the ridge, with a clutch of pots.
  for (const x of [-b.halfX + 0.9, b.halfX - 0.9]) chimney(f, b, m, x, { pots: 4, rise: 1.5, w: 1.15, d: 0.85, mat: M.brick });
  chimney(f, b, m, -2.2, { pots: 3, rise: 1.2, w: 1.0, d: 0.75, mat: M.brick });
  // The front: bays and the door on the ground floor, the board over them, windows above and two dormers in the roof.
  for (const x of [-4.6, 4.6]) bayWindow(f, m, { x, w: 2.6, depth: 0.55, h: 1.5, base: 0.7, wallZ: front });
  doorAt(f, m, { x: 0, w: 1.2, h: 2.2, wallZ: front, face: 1, colour: '#7a1f2b', lamp: false });
  // A canopy over the door on two posts, with lanterns either side of it.
  for (const sx of [-1, 1]) {
    f.box(0.12, 2.5, 0.12, M.timber, sx * 1.05, 1.25, front + 1.25, 0.6);
    f.box(0.3, 0.2, 0.3, M.stone, sx * 1.05, 0.1, front + 1.25, 1);
    f.add(new THREE.CylinderGeometry(0.1, 0.12, 0.34, 6), M.lampGlow, sx * 2.0, 2.45, front + 0.12);
    f.add(new THREE.ConeGeometry(0.15, 0.14, 6), M.iron, sx * 2.0, 2.69, front + 0.12);
  }
  const canopy = f.box(2.9, 0.07, 1.6, M.slate, 0, 2.68, front + 0.75, 1);
  canopy.rotation.x = 0.16;
  f.box(2.9, 0.16, 0.08, M.paintDark, 0, 2.5, front + 1.5, 0.6);
  // The name board over the ground floor, lit after dark.
  signBoard(ctx, f, fasciaTexture(random, { text: b.name.toUpperCase(), sub: 'FREE HOUSE · ALES · GOOD FOOD', bg: '#1b2f22', fg: '#e8d9a0', font: 'bold 82px Georgia, serif', width: 1536, height: 192 }), 11.8, 0.82, 0, 3.18, front, 1, 0.45);
  for (const x of [-6.4, -3.2, 0, 3.2, 6.4]) windowAt(f, m, { x, y: 4.35, w: 1.0, h: 1.3, wallZ: front, face: 1, shutters: M.paintDark, flowers: x === 0 || x === 6.4 });
  const roofInfo = info;
  for (const x of [-5, 5]) dormer(f, m, { x, b, roofInfo, roofMat: M.slate });
  // Hanging baskets either side of the door.
  for (const sx of [-1, 1]) {
    f.add(new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.iron, sx * 1.55, 2.2, front + 0.4);
    f.add(flowerClump(stream(1511, 'pubBaskets', sx), { r: 0.19, index: 0, size: 0.8 }), M.bedding, sx * 1.55, 2.19, front + 0.4);
    f.box(0.03, 0.03, 0.4, M.iron, sx * 1.55, 2.55, front + 0.2, 0.6);
  }
  hangingSign(ctx, f, pubSignTexture(random, b.name), -7.5, 4.0, front);
  // The back: windows, a kitchen extension with a flue, and a yard door.
  for (const x of [-6, -2.5, 2.5, 6]) {
    windowAt(f, m, { x, y: 1.7, w: 1.0, h: 1.2, wallZ: back, face: -1 });
    windowAt(f, m, { x, y: 4.2, w: 1.0, h: 1.3, wallZ: back, face: -1 });
  }
  // The kitchen extension: three rendered walls (the pub's own back wall is the fourth) under the lead roof, not a solid block.
  f.box(7, 3.2, 0.25, M.renders['#ece5d0'], 0, 1.6 - 0.2, back - 2.875, 1.2);
  for (const sx of [-1, 1]) f.box(0.25, 3.2, 3, M.renders['#ece5d0'], sx * 3.375, 1.6 - 0.2, back - 1.5, 1.2);
  f.box(7.4, 0.2, 3.4, M.lead, 0, 3.25, back - 1.5, 1);
  kitchenDressing(f, m, M, back, underfoot(ctx, f));
  f.add(new THREE.CylinderGeometry(0.16, 0.16, 1.8, 10), M.lead, 1.8, 4.1, back - 1.5);
  f.add(new THREE.CylinderGeometry(0.21, 0.16, 0.12, 10), M.lead, 1.8, 5.0, back - 1.5);
  const parts = pubParts(b); // where the placement list has them (villagePlaces.ts, #1228)
  f.solid(parts.kitchen.x, 1.5, parts.kitchen.z, VILLAGE_SOLID.kitchen[0], 1.6, VILLAGE_SOLID.kitchen[1]);
  // The west end (the car park side): a side door under a light and windows; the east end: windows and a climbing rose on a trellis.
  const west = sideFrame(f, b, -1);
  doorAt(west, m, { x: 0.6, w: 1.0, h: 2.1, wallZ: 0, face: 1, colour: '#7a1f2b', lamp: true });
  west.add(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 6), M.lampGlow, -1.2, 2.5, 0.12);
  for (const x of [-3.2, 3.2]) {
    windowAt(west, m, { x, y: 1.7, w: 1.0, h: 1.2, wallZ: 0, face: 1 });
    windowAt(west, m, { x: x, y: 4.2, w: 1.0, h: 1.3, wallZ: 0, face: 1 });
  }
  windowAt(west, m, { x: 0.6, y: 4.2, w: 1.0, h: 1.3, wallZ: 0, face: 1 });
  const notice = noticeTexture(random, 'WHAT\'S ON', 8);
  west.add(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshStandardMaterial({ map: notice, roughness: 0.6 }), -2.0, 1.5, 0.05);
  const east = sideFrame(f, b, 1);
  for (const x of [-2.6, 2.6]) {
    windowAt(east, m, { x, y: 1.7, w: 1.0, h: 1.2, wallZ: 0, face: 1, flowers: true });
    windowAt(east, m, { x, y: 4.2, w: 1.0, h: 1.3, wallZ: 0, face: 1 });
  }
  windowAt(east, m, { x: 0, y: 4.2, w: 1.0, h: 1.3, wallZ: 0, face: 1 });
  east.box(1.2, 2.2, 0.05, M.weathered, 0, 1.1, 0.06, 0.6);
  for (let k = 0; k < 14; k++) east.add(new THREE.IcosahedronGeometry(0.1, 0), k % 4 === 0 ? M.blooms[0] : M.leaf, ((k * 37) % 11) / 10 - 0.55, 0.4 + ((k * 53) % 17) / 8, 0.12);
  // Barrels and an A-board at the door.
  const barrel = new THREE.MeshStandardMaterial({ map: barrelTexture(), roughness: 0.8 });
  for (const p of parts.barrels) {
    f.add(new THREE.CylinderGeometry(0.34, 0.3, 0.8, 14), barrel, p.x, 0.4, p.z);
    f.add(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 14), M.weathered, p.x, 0.82, p.z);
    f.solid(p.x, 0.4, p.z, VILLAGE_SOLID.pubBarrel, 0.42, VILLAGE_SOLID.pubBarrel);
  }
  const aBoard = new THREE.MeshStandardMaterial({ map: chalkBoardTexture(random, ['TODAY', 'Sunday Roast', 'Real Ales', 'Quiz Thurs']), roughness: 0.7 });
  for (const s of [-1, 1]) {
    const leg = f.box(0.55, 0.9, 0.04, M.weathered, 3.2 + s * 0.0, 0.5, front + 1.0 + s * 0.2, 0.6);
    leg.rotation.x = s * -0.22;
    if (s > 0) f.add(new THREE.PlaneGeometry(0.48, 0.72), aBoard, 3.2, 0.5, front + 1.0 + 0.2 + 0.03).rotation.x = -0.22;
  }
  f.solid(parts.aBoard.x, 0.5, parts.aBoard.z, VILLAGE_SOLID.aBoard, 0.5, VILLAGE_SOLID.aBoard);
  // The beer garden's picnic tables and the car park.
  const parasol = new THREE.MeshStandardMaterial({ color: 0xb02a2a, roughness: 0.8, side: THREE.DoubleSide });
  ctx.S.v.pub.benches.forEach((t, i) => picnicTable(ctx, t.x, t.z, i > 0 ? parasol : null)); // the second table has the parasol
  void S;
  return f;
}

/** A group of their own for vehicles parked for good, so they are merged with each other, sharing most materials, and left out together when they are behind you (#2276). */
export function parkedGroup(root: THREE.Object3D): THREE.Group {
  const parked = new THREE.Group();
  parked.name = 'village-parked';
  parked.userData.still = true;
  root.add(parked);
  return parked;
}

/** Where a vehicle is parked for good, and as what: its tyres at `y`, its nose along +z turned by `yaw`. `size` is its collider's, if not the one it is parked with elsewhere. */
interface Parking { kind: string; colour: number; reg: string | null; x: number; y: number; z: number; yaw: number; size?: { hw: number, hl: number, h: number } }

/** Stands one of the farm's own vehicle models in `parked` as scenery, its lamps off for good, with a box to ride into: in no fleet and no save, for nobody to get on. */
export function parkVehicle(ctx: Pick<VillageContext, 'fixedBox'>, parked: THREE.Group, { kind, colour, reg, x, y, z, yaw, size = PARKED_SIZES[kind] }: Parking): ReturnType<typeof buildVehicleBody> {
  const body = buildVehicleBody(kind, colour, reg);
  body.object.position.set(x, y - body.spec.offset - (body.spec.layout.spawnSag ?? 0), z);
  body.object.rotation.y = yaw;
  // The halos round its lamps were drawn, clear, a call each.
  for (const halo of [...(body.object.userData.beams ?? []), ...(body.object.userData.tailHalos ?? [])]) halo.visible = false;
  parked.add(body.object);
  if (!size) throw new TypeError(`no parked size for ${kind}`); // reading its height threw
  const turn = Math.abs(Math.sin(yaw)) > 1e-6 ? [yaw] : [];
  ctx.fixedBox(x, y + size.h / 2, z, size.hw, size.h / 2, size.hl, ...turn);
  return body;
}

/** The pub's car park: tarmac with its bays marked in the street's paint (`line`), a kerb along the back, the way in off the road with its give-way line, and a few cars parked in the bays. Its wall, strip and board are carParkProps.ts's. */
export function buildCarPark(ctx: VillageContext, line: THREE.Material): { bay: number, kind: string, colour: number, x: number, z: number, object: THREE.Object3D }[] {
  const { M, S, random, heights } = ctx;
  const c = S.carPark;
  const w = c.maxX - c.minX;
  const d = c.maxZ - c.minZ;
  const cx = (c.minX + c.maxX) / 2;
  const cz = (c.minZ + c.maxZ) / 2;
  const y = heights.heightAt(cx, cz);
  const entryLocal = [c.entry.minX - c.minX, c.entry.maxX - c.minX];
  const tex = carParkTexture(random, w, d, entryLocal);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(cx, y + CAR_PARK_LIFT, cz);
  plane.receiveShadow = true;
  ctx.root.add(plane);
  plane.material.userData.flat = true;
  const marked = carParkBays(w, d, entryLocal);
  const badge = marked.find((b) => b.disabled);
  const symbol = badge ? badgeSymbol(c.minX + badge.x + BADGE.wide / 2, c.minZ + badge.z + badge.d / 2) : [];
  ctx.root.add(raisedPaint([...bayLines(c, marked), ...symbol], () => y + CAR_PARK_LIFT, line));
  // The kerb along the north edge and the hedge beyond, which carParkProps.ts draws.
  const kerb = (px: number, pz: number, kw: number, kd: number): void => {
    const o = new THREE.Mesh(worldBox(kw, 0.14, kd, 0.6), M.kerb);
    o.position.set(px, y + 0.07, pz);
    ctx.root.add(o);
  };
  kerb(cx, c.minZ - 0.1, w + 0.4, 0.2);
  const H = VILLAGE_SOLID.carParkHedge; // as the placement list has it (villagePlaces.ts, #1228)
  ctx.fixedBox(cx, y + 0.7, c.minZ - H.out, w / 2 + H.over, 0.7, H.half);
  // The way in from the road: tarmac from the car park's south edge across the dropped kerb (the pavement stops for `entry`) and under the road's
  // edge, which is drawn over it, so the two meet flush with no ground between.
  const apronMat = new THREE.MeshStandardMaterial({ map: ctx.tarmac, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const apronX0 = c.entry.minX;
  const apronX1 = c.entry.maxX;
  const apronZ0 = c.maxZ - 0.2;
  const columns = 3;
  const rows = 6;
  const pos = [];
  const uv = [];
  const idx = [];
  const lift = APRON_LIFT; // as the road, under its polygon offset
  for (let k = 0; k <= columns; k++) {
    const px = apronX0 + ((apronX1 - apronX0) * k) / columns;
    const at = S.roadAt(px, apronZ0 + 6).at;
    // To the kerb laid flush along the road's edge (carParkProps.ts), which this sheet's polygon offset would draw it over; with none there, tucked a little under the road.
    const edge = at.z - Math.abs(at.tx) * (S.roadHalfWidth + (S.crossing.length ? MOUTH_KERB.wide - 0.005 : -0.4));
    for (let r = 0; r <= rows; r++) {
      const pz = apronZ0 + ((edge - apronZ0) * r) / rows;
      pos.push(px, heights.heightAt(px, pz) + lift, pz);
      uv.push(((k / columns) * (apronX1 - apronX0)) / (S.roadHalfWidth * 2), (r / rows) * ((edge - apronZ0) / 4));
      if (k > 0 && r > 0) {
        const i1 = k * (rows + 1) + r;
        const i0 = (k - 1) * (rows + 1) + r;
        idx.push(i0 - 1, i0, i1 - 1, i0, i1, i1 - 1);
      }
    }
  }
  const apronGeo = new THREE.BufferGeometry();
  apronGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  apronGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  apronGeo.setIndex(idx);
  apronGeo.computeVertexNormals();
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.receiveShadow = true;
  apron.frustumCulled = false;
  apronMat.userData.flat = true;
  ctx.root.add(apron);
  const out = S.roadAt((apronX0 + apronX1) / 2, apronZ0 + 6).at;
  ctx.root.add(raisedPaint(carParkGiveWay(carParkMouth(c, out, S.roadHalfWidth), S.curb - S.roadHalfWidth), topOf(apronGeo), line));
  // Cars in some of the bays: a different few every time, of the farm's two kinds in different colours and plates, nose to the hedge in the north row and to the road in
  // the south. The disabled bay is left for a blue badge.
  const bays = carParkSpots(c); // the bays a car may take, as the placement list has them (villagePlaces.ts, #1228)
  const kinds = CAR_PARK_KINDS;
  const colours = [0x3d5a80, 0x8a3b2e, 0xc9c3b0, 0x2f4a3a, 0x6a6e72, 0x9a7b2e, 0x7a2a22, 0x20262c];
  const letters = 'ABCDEFGHJKLMNPRSTUVWXY';
  const pick = <T>(list: ArrayLike<T>): T => list[Math.floor(random() * list.length)];
  const reg = () => `${pick(letters)}${Math.floor(random() * 90) + 10}${pick(letters)} ${pick(letters)}${pick(letters)}${pick(letters)}`;
  const taken = bays.map((bay) => ({ bay, r: random() })).sort((p, q) => p.r - q.r).slice(0, 3); // three, as before: each car is a good many draw calls
  const cars: { bay: number, kind: string, colour: number, x: number, z: number, object: THREE.Object3D }[] = [];
  const parked = parkedGroup(ctx.root);
  for (const { bay: { bay, x: px, z: pz } } of taken) {
    const kind = pick(kinds);
    const colour = pick(colours);
    const at = { x: px, y: y + CAR_PARK_LIFT, z: pz, yaw: bay.row === 'north' ? Math.PI : 0 }; // on the car park's sheet
    const { object } = parkVehicle(ctx, parked, { kind, colour, reg: kind === 'tor' ? reg() : null, ...at });
    cars.push({ bay: bay.x, kind, colour, x: px, z: pz, object });
  }
  return cars;
}

// The shop ----------------------------------------------------------------------------------------------------------------------------

export function buildShop(ctx: VillageContext, b: BuildingOf<'shop'> | undefined): Frame {
  if (!b) throw new TypeError('the village has no shop'); // framing it threw
  const { M, random } = ctx;
  const f = frameFor(ctx, b);
  const m = mixed(M, { wall: M.brick, roof: M.slate, ridgeCap: M.slate });
  // Its front pipes stand out by the corners, either side of the name board.
  const info = shellAndRoof(f, b, m, { plinthMat: M.stone, solidWalls: false, ground: underfoot(ctx, f, TERRACE_LIFT), pipes: { front: [0.1 - b.halfX, b.halfX - 0.1] } });
  void info;
  const { halfX, halfZ, wallHeight: wH } = b;
  const t = 0.3; // the walls' thickness
  const wallBox = (w: number, h: number, d: number, px: number, py: number, pz: number): void => {
    f.box(w, h, d, M.brick, px, py, pz, 1.2);
    f.solid(px, py, pz, w / 2, h / 2, d / 2);
  };
  // Back and side walls whole; the front in pieces round the bay window and the door.
  wallBox(halfX * 2, wH + 0.4, t, 0, (wH - 0.4) / 2, -halfZ + t / 2);
  for (const sx of [-1, 1]) wallBox(t, wH + 0.4, halfZ * 2, sx * (halfX - t / 2), (wH - 0.4) / 2, 0);
  const parts = shopParts(b); // where the placement list has them (villagePlaces.ts, #1228)
  const bayX = parts.bay.x;
  const bayHalf = VILLAGE_SOLID.bay.half;
  const door = b.door;
  if (typeof door !== 'object') throw new TypeError('the shop has no door to place'); // the layout gives it a point; without one, reading it threw
  const doorX = (door.x - b.x) * (Math.cos(b.yaw) > 0 ? 1 : -1); // the door's place along the front, in the frame (turned about on a south-side shop)
  const doorHalf = 0.55;
  const frontZ = halfZ - t / 2;
  const seg = (x0: number, x1: number, y0: number, y1: number): void => {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
    wallBox(x1 - x0, y1 - y0, t, (x0 + x1) / 2, (y0 + y1) / 2, frontZ);
  };
  seg(-halfX, bayX - bayHalf, -0.4, wH);
  seg(bayX - bayHalf, bayX + bayHalf, -0.4, 0.65); // under the window
  seg(bayX - bayHalf, bayX + bayHalf, 2.55, wH); // over it
  seg(bayX + bayHalf, doorX - doorHalf, -0.4, wH);
  seg(doorX - doorHalf, doorX + doorHalf, 2.2, wH); // over the door
  seg(doorX + doorHalf, halfX, -0.4, wH);
  // The floor, the ceiling and the first floor above.
  f.box(halfX * 2 - t * 2, 0.1, halfZ * 2 - t * 2, M.paving, 0, 0.0, 0, 1.2);
  f.box(halfX * 2 - t * 2, 0.12, halfZ * 2 - t * 2, M.timber, 0, 2.95, 0, 0.8);
  // The window is glass you cannot walk through, and the bow sticks out in front of it.
  f.solid(bayX, 1.6, parts.bay.z, bayHalf + 0.1, 1.0, 0.3);
  // The shopfront: a bow window on the front wall with its glass open to the shop, the fascia over it, the door standing open.
  bayWindow(f, mixed(M, { glow: M.clear, glass: M.clear }), { x: bayX, w: 4.4, depth: 0.5, h: 1.8, base: 0.65, wallZ: halfZ, roofMat: M.lead, lit: false });
  signBoard(ctx, f, fasciaTexture(random, { text: b.name.toUpperCase(), sub: b.sub, bg: '#2a4a36', fg: '#f0e6b8', font: 'bold 84px Georgia, serif', width: 1536, height: 192 }), 10.4, 0.8, 0, 3.4, halfZ, 1, 0.4);
  for (const sx of [-1, 1]) f.box(0.11, 2.25, t + 0.06, M.paint, doorX + sx * (doorHalf + 0.045), 1.12, halfZ - t / 2, 0.6); // the door frame, jambs and head, the jambs 1 cm in front of the bricks they line
  f.box(doorHalf * 2 + 0.2, 0.1, t + 0.06, M.paint, doorX, 2.2, halfZ - t / 2, 0.6);
  f.box(1.3, 0.1, 0.1, M.stone, doorX, 2.25, halfZ, 1); // lintel
  // The step is deep enough to stand the open door on, which hangs from the right jamb swung out to 75 degrees, clear of the step and the doorway.
  f.box(1.9, 0.15, 1.0, M.stone, doorX + 0.2, 0.075, halfZ + 0.5, 1);
  const swing = (75 * Math.PI) / 180;
  const hinge = { x: doorX + doorHalf - 0.03, z: halfZ + 0.04 };
  const leaf = f.box(0.95, 2.0, 0.05, M.doors['#2d4a3a'], hinge.x - Math.cos(swing) * 0.475, 1.17, hinge.z + Math.sin(swing) * 0.475, 0.95);
  leaf.rotation.y = Math.PI + swing;
  // First floor windows (the flat above), a dormer each side, chimneys.
  for (const x of [-3.6, 0, 3.6]) windowAt(f, m, { x, y: 4.5, w: 0.95, h: 1.05, wallZ: halfZ, face: 1, shutters: M.paintDark, lintel: 'brick' });
  for (const x of [-3, 3]) windowAt(f, m, { x, y: 4.5, w: 0.95, h: 1.05, wallZ: -halfZ, face: -1, lintel: 'brick' });
  for (const x of [-halfX + 0.9, halfX - 0.9]) chimney(f, b, mixed(m, { brick: M.brick }), x, { pots: 2, rise: 1.2 });
  for (const sx of [-1, 1]) {
    const sf = sideFrame(f, b, sx);
    windowAt(sf, m, { x: 0, y: 1.6, w: 1.0, h: 1.2, wallZ: 0, face: 1, lintel: 'brick' });
    windowAt(sf, m, { x: 0, y: 4.5, w: 1.0, h: 1.05, wallZ: 0, face: 1, lintel: 'brick' });
  }
  // A striped awning over the door only (the bow window has its own lead hood), clear of the fascia board above it.
  const awnMat = new THREE.MeshStandardMaterial({ map: awningTexture(), roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.1 });
  const awn = f.add(new THREE.PlaneGeometry(2.6, 1.1), awnMat, doorX, 2.6, halfZ + 0.52);
  awn.rotation.x = -Math.PI / 2 + 0.38;
  for (const sx of [-1, 1]) f.box(0.04, 0.04, 1.2, M.iron, doorX + sx * 1.2, 2.62, halfZ + 0.55, 0.6).rotation.x = 0.38;
  // Inside: a counter along the right, shelves on the back and left walls, a freezer, a paper rack, lights. The sweets jar and the pasty warmer
  // on the counter are what you buy from (proxies, ctx.shopProxies).
  const stock = shopInteriorTexture(random, true);
  const shelfMat = new THREE.MeshStandardMaterial({ map: stock, roughness: 0.8 });
  const zBack = -halfZ + t;
  for (let i = 0; i < 3; i++) {
    const sx = -halfX + t + 1.9 + i * 3.4;
    f.box(3.1, 2.2, 0.35, M.timber, sx, 1.1, zBack + 0.18, 0.8);
    f.add(new THREE.PlaneGeometry(3.0, 2.0), shelfMat, sx, 1.1, zBack + 0.37);
    f.solid(sx, 1.1, zBack + 0.18, 1.55, 1.1, 0.18);
  }
  f.box(0.35, 2.2, 5.5, M.timber, -halfX + t + 0.18, 1.1, -0.3, 0.8);
  f.add(new THREE.PlaneGeometry(5.3, 2.0), shelfMat, -halfX + t + 0.37, 1.1, -0.3).rotation.y = Math.PI / 2;
  f.solid(-halfX + t + 0.18, 1.1, -0.3, 0.18, 1.1, 2.75);
  // The counter, the till, the scales, the post office hatch.
  const { counter, freezer } = shopFittings(b); // where what was left in the old shop is put clear of them (villagePlaces.ts, #1537)
  const { x: cx, z: cz } = counter;
  f.box(3.6, 1.0, 0.7, M.timber, cx, 0.5, cz, 0.8);
  f.box(3.8, 0.05, 0.85, M.weathered, cx, 1.02, cz, 0.8);
  f.solid(cx, 0.5, cz, counter.hx, 0.55, counter.hz);
  f.box(0.5, 0.25, 0.4, M.iron, cx + 1.3, 1.17, cz, 0.6); // the till
  f.add(new THREE.BoxGeometry(0.4, 0.06, 0.3), M.lead, cx + 0.5, 1.07, cz);
  f.add(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 10), M.iron, cx + 0.5, 1.11, cz); // the scales' pan
  const hatch = new THREE.MeshStandardMaterial({ map: fasciaTexture(random, { text: 'POST OFFICE', bg: '#b4141b', fg: '#f6efe0', accent: '#f6efe0', font: 'bold 70px Arial, Helvetica, sans-serif', width: 768, height: 128 }), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0 });
  ctx.night.push({ mat: hatch, strength: 0.3 });
  hatch.emissiveMap = hatch.map;
  f.add(new THREE.PlaneGeometry(1.4, 0.23), hatch, cx - 1.2, 2.2, cz - 0.3);
  // The jar of sweets (a glass jar full of colours) and the pasty warmer (a lit glass cabinet), on the counter.
  const jar = new THREE.Group();
  jar.position.set(cx - 1.4, 1.05, cz);
  f.group.add(jar);
  jar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.36, 14), M.clear));
  for (let k = 0; k < 26; k++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), M.blooms[k % 4]);
    s.position.set(Math.cos(k * 2.1) * 0.09 * ((k % 3) + 1) / 2, -0.15 + (k % 7) * 0.045, Math.sin(k * 2.1) * 0.09 * ((k % 3) + 1) / 2);
    jar.add(s);
  }
  { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), M.red); o.position.set(0, 0.2, 0); jar.add(o); }
  const warmer = new THREE.Group();
  warmer.position.set(cx + 0.3, 1.05, cz);
  f.group.add(warmer);
  { const o = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.4), M.iron); o.position.set(0, 0.02, 0); warmer.add(o); }
  { const o = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.36, 0.36), M.clear); o.position.set(0, 0.22, 0); warmer.add(o); }
  const crust = new THREE.MeshStandardMaterial({ color: 0xc88a45, roughness: 0.8 });
  for (let k = 0; k < 4; k++) {
    const pasty = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.13, 3, 8), crust);
    pasty.rotation.z = Math.PI / 2;
    pasty.position.set(-0.24 + k * 0.16, 0.1, ((k % 2) - 0.5) * 0.14);
    warmer.add(pasty);
  }
  { const o = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.12), M.signGlow); o.position.set(0, 0.42, 0); warmer.add(o); }
  ctx.shopProxies.push(proxyAt(ctx, f, 'sweets', cx - 1.4, 1.25, cz, 0.5, 0.55, 0.5), proxyAt(ctx, f, 'pasty', cx + 0.3, 1.25, cz, 0.85, 0.5, 0.55));
  // A freezer chest, a paper rack and a stack of baskets, and ceiling lights that glow after dark.
  f.box(1.4, 0.9, 0.7, M.paint, -halfX + t + 1.0, 0.45, 1.8, 0.6);
  f.box(1.3, 0.04, 0.6, M.clear, -halfX + t + 1.0, 0.92, 1.8, 0.6);
  f.solid(freezer.x, 0.45, freezer.z, freezer.hx, 0.45, freezer.hz);
  for (const x of [-3, 0, 3]) f.box(1.2, 0.05, 0.3, M.signGlow, x, 2.85, 0, 0.6);
  // Outside: a pillar box on the pavement, crates of vegetables, a newspaper stand, a bench, the blade sign and an ice cream board.
  const post = pillarBox(ctx, f, parts.pillarBox.x, parts.pillarBox.z);
  void post;
  const crate = (px: number, pz: number, colour: number): void => {
    f.box(0.7, 0.28, 0.5, M.weathered, px, 0.14, pz, 0.6);
    f.box(0.62, 0.12, 0.44, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9 }), px, 0.33, pz, 0.6);
    f.solid(px, 0.2, pz, VILLAGE_SOLID.crate[0], 0.2, VILLAGE_SOLID.crate[1]);
  };
  const crateColours = [0xb02a2a, 0x6aa04a, 0xd89a2a];
  parts.crates.forEach((p, i) => crate(p.x, p.z, crateColours[i] ?? 0xb02a2a));
  f.box(0.8, 0.9, 0.35, M.weathered, 0.4, 0.45, halfZ + 0.35, 0.6);
  // The "Post Office" blade sign: an iron bracket out of the front wall near the corner, on a plate screwed to the wall, and the double-sided board hung from it on two hangers.
  {
    const bx = halfX - 0.7;
    const armY = 4.95;
    const bz = halfZ + 0.62;
    f.box(0.12, 0.5, 0.05, M.iron, bx, armY - 0.1, halfZ + 0.02, 0.6); // the wall plate
    f.box(0.06, 0.06, 1.3, M.iron, bx, armY, halfZ + 0.62, 0.6); // the arm
    const brace = f.box(0.04, 0.04, 0.9, M.iron, bx, armY - 0.35, halfZ + 0.4, 0.6); // the stay from the wall plate up under the arm
    brace.rotation.x = -0.45;
    f.add(new THREE.SphereGeometry(0.05, 8, 6), M.iron, bx, armY, halfZ + 1.27); // the finial
    for (const dz of [-0.27, 0.27]) f.add(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 5), M.iron, bx, armY - 0.12, bz + dz); // the hangers, sunk into the arm and the board
    const bh = 0.9;
    const cy = armY - 0.2 - bh / 2;
    f.box(0.06, bh + 0.08, 0.76, M.paintDark, bx, cy, bz, 0.6);
    const mat = signMaterial(ctx, bladeSignTexture(random, ['POST', 'OFFICE']), 0.3);
    for (const s of [-1, 1]) {
      const plane = f.add(new THREE.PlaneGeometry(0.72, bh), mat, bx + s * 0.033, cy, bz);
      plane.rotation.y = (s * Math.PI) / 2;
    }
  }
  return f;
}

/** An invisible box on a building's frame to look at and press E on: returns { id, mesh, world } with the mesh in the frame. */
function proxyAt<I extends string>(ctx: VillageContext, f: Frame, id: I, x: number, y: number, z: number, w: number, h: number, d: number): VillageProxy<I> {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  mesh.position.set(x, y, z);
  f.group.add(mesh);
  mesh.userData.proxyId = id;
  return { id, mesh };
}

/** A pillar box: a red cast cylinder with a domed cap, a slot and a plate, on the pavement beside the shop. */
export function pillarBox(ctx: Pick<VillageContext, 'M' | 'random'>, f: Frame, x: number, z: number): void {
  const { M, random } = ctx;
  f.add(new THREE.CylinderGeometry(0.33, 0.35, 0.2, 18), M.concrete, x, 0.0, z); // the plinth, sunk
  f.add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 18), M.red, x, 0.15, z); // the foot band
  f.add(new THREE.CylinderGeometry(0.26, 0.26, 1.0, 18), M.red, x, 0.65, z); // the body
  f.add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 18), M.red, x, 1.13, z); // the rim the cap sits on
  const cap = f.add(new THREE.SphereGeometry(0.28, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.red, x, 1.15, z);
  cap.scale.set(1, 0.7, 1);
  f.add(new THREE.CylinderGeometry(0.06, 0.07, 0.07, 10), M.red, x, 1.38, z); // the finial
  f.add(new THREE.BoxGeometry(0.36, 0.1, 0.05), M.paintDark, x, 0.92, z + 0.255); // the letter aperture, dark
  f.add(new THREE.BoxGeometry(0.42, 0.035, 0.1), M.red, x, 0.99, z + 0.27); // and its hood
  f.add(new THREE.PlaneGeometry(0.2, 0.14), new THREE.MeshStandardMaterial({ map: noticeTexture(random, 'LAST COLLECTION', 3), roughness: 0.6 }), x, 0.6, z + 0.262); // the collection plate
  f.solid(x, 0.75, z, VILLAGE_SOLID.pillarBox, 0.75, VILLAGE_SOLID.pillarBox);
}

// The garage ----------------------------------------------------------------------------------------------------------------------------

/** What `rollerDoorTexture` and `bollardTexture` draw from the village's stream. */
const ROLLER_DOOR_DRAWS = 3014;
const BOLLARD_DRAWS = 420;

/** A round bollard: a painted post with a domed top, `r` thick and `h` tall, standing at (x, z). */
function bollard(f: Frame, mat: THREE.Material, x: number, z: number, h: number, r: number): void {
  f.add(new THREE.CylinderGeometry(r, r * 1.08, h, 14), mat, x, h / 2, z);
  f.add(new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, h, z);
}

/** The painted room every window of the garage looks into: a roller blind half down and a mug-sized jug on the sill, where the houses' curtains and flowers would be wrong. */
const OFFICE_BLIND = 2;

export function buildGarage(ctx: VillageContext, b: BuildingOf<'garage'> | undefined): Frame {
  if (!b) throw new TypeError('the village has no garage'); // framing it threw
  const { S, random } = ctx;
  // Its near-black trims are one material, its whites another and its fittings iron, so each is one mesh.
  const M = mixed(ctx.M, { paintDark: ctx.M.gutter, fascia: ctx.M.paint, brass: ctx.M.iron });
  const f = frameFor(ctx, b);
  const m = mixed(M, { wall: M.brick, roof: M.tin, ridgeCap: M.tin });
  const ground = (x: number, z: number): number => {
    const p = f.world(x, z);
    const fc = S.forecourt;
    return underfoot(ctx, f, p.x > fc.minX && p.x < fc.maxX && p.z > fc.minZ && p.z < fc.maxZ ? FORECOURT_LIFT : 0)(x, z); // the concrete is before it, and the bank behind
  };
  // Its walls go down (`sink`: a whole number of the brick's repeats with the wall above, so the gable's courses carry on from it) to the bank behind it (#1520), and to the brook's at its end. The front's first pipe comes down between the stack of tyres and the roller door.
  shellAndRoof(f, b, m, { plinth: 0, eave: 0.3, verge: 0.2, sink: 2.8, ground, pipes: { front: [0.8 - b.halfX, b.halfX - 0.35] } });
  f.box(b.halfX * 2 + 0.1, 0.12, b.halfZ * 2 + 0.1, M.concrete, 0, 0.34, 0, 4); // a concrete course at the foot of it, all round
  f.solid(0, b.wallHeight / 2, 0, b.halfX, b.wallHeight / 2 + 0.6, b.halfZ);
  const front = b.halfZ;
  // Two workshop bays, each a roller door in a steel frame with its shutter box over it, and an ordinary steel door at the end for staff.
  const doorW = 3.6;
  const doorH = 2.6;
  const bollardMat = new THREE.MeshStandardMaterial({ map: bollardTexture(random), roughness: 0.6 });
  const shutter = new THREE.MeshStandardMaterial({ map: rollerDoorTexture(random), roughness: 0.6, metalness: 0.3 });
  overFrom(shutter, 2);
  skipDraws(random, ROLLER_DOOR_DRAWS); // the second door had a texture of its own: they share one now, and all after stands where it stood
  const bay = (dx: number): void => {
    f.box(doorW + 0.5, doorH + 0.4, 0.14, M.iron, dx, doorH / 2 + 0.2, front + 0.02, 0.6);
    f.add(worldBox(doorW, doorH, 0.06, doorW, doorH), shutter, dx, doorH / 2 + 0.02, front + 0.08);
    f.box(doorW + 0.5, 0.35, 0.3, M.iron, dx, doorH + 0.5, front + 0.12, 0.6); // the shutter box
    for (const sx of [-1, 1]) bollard(f, bollardMat, dx + sx * (doorW / 2 + 0.55), front + 0.9, 0.9, 0.07);
  };
  bay(-4.4);
  bay(3.0);
  doorAt(f, m, { x: 6.5, w: 0.95, h: 2.1, wallZ: front, face: 1, doorMat: new THREE.MeshStandardMaterial({ color: 0x35506a, roughness: 0.5, metalness: 0.3 }), fanlight: false, lamp: false });
  // The sign over the lot, clear of the shutter box and under the eaves, its board the shape of its texture (a stretched one reads badly).
  const name = signBoard({ M, night: ctx.night }, f, fasciaTexture(random, { text: b.name.toUpperCase(), sub: 'MOT · SERVICING · REPAIRS · TYRES', bg: '#1b2a44', fg: '#f2f2ee', accent: '#e8c23a', font: 'bold 96px Arial, Helvetica, sans-serif', width: 2048, height: 192 }), 8, 0.75, -0.5, 3.74, front, 1, 0.5);
  // A window in the end the street sees; the one the lane sees first, from the bridge, has the name on a smaller board, a window and a vent up in its gable; and
  // the back, over the pub's car park, two windows and the workshop's extractor (#1520).
  const trim = mixed(m, { stone: M.concrete });
  windowAt(sideFrame(f, b, 1), trim, { x: 0, y: 2.3, w: 0.95, h: 1.2, wallZ: 0, face: 1, room: OFFICE_BLIND });
  const end = sideFrame(f, b, -1);
  end.box(6.54, 0.74, 0.08, M.paintDark, 0, 3.6, 0.02, 0.6);
  end.add(new THREE.PlaneGeometry(6.4, 0.6), name.material, 0, 3.6, 0.065);
  windowAt(end, trim, { x: 1.7, y: 1.95, w: 0.95, h: 1.2, wallZ: 0, face: 1, room: OFFICE_BLIND });
  louvre(end, M, { x: 0, y: 4.72, w: 0.7, h: 0.5, wallZ: 0 });
  for (const x of [-4.6, 4.6]) windowAt(f, trim, { x, y: 2.3, w: 0.95, h: 1.2, wallZ: -b.halfZ, face: -1, room: OFFICE_BLIND });
  louvre(f, M, { x: 0.4, y: 3.1, w: 0.9, h: 0.7, wallZ: -b.halfZ, face: -1 });
  f.add(new THREE.CylinderGeometry(0.14, 0.14, 1.4, 10), M.gutter, -b.halfX + 1.2, b.ridge + 0.4, 0);
  const enamel = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2, vertexColors: true }); // every plain painted thing here, each in its own colour (`tinted`), as one mesh
  // A stack of tyres (tori), oil drums and a rack by the workshop door, an air line on a post.
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 });
  const parts = garageParts(b); // where the placement list has them (villagePlaces.ts, #1228)
  for (let i = 0; i < 6; i++) {
    const t = f.add(new THREE.TorusGeometry(0.28, 0.12, 8, 16), tyreMat, parts.tyres.x + (i % 2 ? 0.03 : 0), 0.14 + Math.floor(i / 1) * 0.0, parts.tyres.z);
    t.position.y = 0.15 + i * 0.24;
    t.rotation.x = Math.PI / 2;
  }
  f.solid(parts.tyres.x, 0.9, parts.tyres.z, VILLAGE_SOLID.tyres, 0.9, VILLAGE_SOLID.tyres);
  const [blue, red] = [0x2f5f9a, 0x8a2a22];
  const drums = [blue, blue, red];
  for (let i = 0; i < 3; i++) {
    const dxp = parts.drums[i]?.x ?? NaN;
    const dzp = parts.drums[i]?.z ?? NaN;
    // Body with its top and bottom as plain steel, three raised rolling hoops, and a bung and a cap in the lid.
    tinted(f.add(new THREE.CylinderGeometry(0.28, 0.28, 0.85, 20, 1, true), enamel, dxp, 0.43, dzp), drums[i]);
    f.add(new THREE.CircleGeometry(0.28, 20), M.iron, dxp, 0.85, dzp).rotation.x = -Math.PI / 2;
    for (const hy of [0.12, 0.43, 0.74]) tinted(f.add(new THREE.TorusGeometry(0.285, 0.018, 6, 20), enamel, dxp, hy, dzp), drums[i]).rotation.x = Math.PI / 2;
    f.add(new THREE.TorusGeometry(0.27, 0.012, 6, 20), M.iron, dxp, 0.855, dzp).rotation.x = Math.PI / 2;
    f.add(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 10), M.iron, dxp + 0.1, 0.862, dzp + 0.08);
    f.add(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 8), M.brass, dxp - 0.12, 0.86, dzp - 0.06);
    f.solid(dxp, 0.43, dzp, VILLAGE_SOLID.drum, 0.43, VILLAGE_SOLID.drum);
  }
  // The parts rack between the roller door and the office: a weathered board with three shelves of packets (plugs, tubes, belts) you buy from,
  // and the stack of tyres by the door is the tyre you buy.
  const rx = -0.6;
  f.box(1.9, 1.5, 0.08, M.weathered, rx, 1.2, front + 0.06, 0.6);
  signBoard({ M, night: ctx.night }, f, fasciaTexture(random, { text: 'PARTS FOR SALE', bg: '#a8271f', fg: '#f6f3ea', accent: '#f6f3ea', font: 'bold 84px Arial, Helvetica, sans-serif', width: 1024, height: 216 }), 1.9, 0.4, rx, 2.28, front + 0.02, 1, 0.3);
  const packets = [
    { id: 'plug' as const, label: 'SPARK PLUG', kind: 'plug', x: rx - 0.68, colour: '#c99a14', w: 0.2, h: 0.15, box: 0xc99a14 },
    { id: 'tube' as const, label: 'INNER TUBE', kind: 'tube', x: rx - 0.08, colour: '#2a5a96', w: 0.3, h: 0.225, box: blue },
    { id: 'belt' as const, label: 'DRIVE BELT', kind: 'belt', x: rx + 0.62, colour: '#a8271f', w: 0.28, h: 0.21, box: red },
  ].map((pk) => ({ ...pk, label: new THREE.MeshStandardMaterial({ map: partPacketTexture(pk.label, pk.colour, pk.kind), roughness: 0.7 }) }));
  for (const y of [0.8, 1.2, 1.6]) {
    f.box(1.8, 0.04, 0.22, M.iron, rx, y - 0.1, front + 0.2, 0.6);
    for (const pk of packets) {
      for (let k = 0; k < 2; k++) {
        const px = pk.x + (k - 0.5) * (pk.w + 0.04);
        const py = y - 0.07 + pk.h / 2; // standing on the shelf's top (y - 0.08), not level with it
        tinted(f.box(pk.w, pk.h, 0.1, enamel, px, py, front + 0.2, 0.6), pk.box);
        f.add(new THREE.PlaneGeometry(pk.w - 0.01, pk.h - 0.01), pk.label, px, py, front + 0.2 + 0.052); // the printed front, clear of the box's face
      }
    }
  }
  for (const pk of packets) ctx.partProxies.push(proxyAt(ctx, f, pk.id, pk.x, 1.2, front + 0.3, 0.6, 1.2, 0.5));
  ctx.partProxies.push(proxyAt(ctx, f, 'tyreQuad', -7.9, 0.75, front + 0.45, 0.9, 1.5, 0.9));
  // The MOT bay: a white-lined rectangle on the forecourt in front of the roller door furthest from the staff's, long side along the wall, and a test centre board with a
  // clipboard on the wall by the staff door.
  const bayX = MOT_BAY.x;
  const bayZ = front + MOT_BAY.front;
  const bayLen = MOT_BAY.len;
  const bayWid = MOT_BAY.wid;
  const bayWorld = f.world(bayX, bayZ);
  const bayY = ctx.heights.heightAt(bayWorld.x, bayWorld.z) - f.y0 + 0.07;
  const lineMat = M.groundPaint;
  const paint = (w: number, d: number, x: number, z: number): THREE.Mesh => f.box(w, 0.012, d, lineMat, x, bayY, z, 0.6);
  paint(bayLen, 0.1, bayX, bayZ - bayWid / 2);
  paint(bayLen, 0.1, bayX, bayZ + bayWid / 2);
  paint(0.1, bayWid + 0.1, bayX - bayLen / 2, bayZ);
  paint(0.1, bayWid + 0.1, bayX + bayLen / 2, bayZ);
  signBoard({ M, night: ctx.night }, f, fasciaTexture(random, { text: 'MOT TEST', sub: 'PARK IN THE BAY, SEE THE BOARD', bg: '#e8c23a', fg: '#1b2a44', accent: '#1b2a44', font: 'bold 96px Arial, Helvetica, sans-serif', width: 1024, height: 256 }), 1.0, 0.25, 6.0, 2.75, front + 0.02, 1, 0.3); // clear of the roller door's frame
  f.box(0.5, 0.7, 0.04, M.weathered, 5.4, 1.5, front + 0.07, 0.6); // the board the clipboard hangs on
  f.box(0.36, 0.5, 0.025, M.paintDark, 5.4, 1.5, front + 0.1, 0.6); // the clipboard
  f.box(0.3, 0.42, 0.012, lineMat, 5.4, 1.5, front + 0.12, 0.6); // its sheet
  f.box(0.12, 0.04, 0.03, M.iron, 5.4, 1.78, front + 0.11, 0.6); // and the clip
  ctx.motProxy = proxyAt(ctx, f, 'mot', 5.4, 1.5, front + 0.3, 1.1, 1.6, 0.7);
  ctx.motBay = { x: bayWorld.x, z: bayWorld.z, yaw: b.yaw + Math.PI / 2 }; // world middle and heading of a vehicle parked along it, beside the wall
  // The forecourt's pumps: three, on an island under the canopy, in a frame of their own that runs from the first to the last (#1520).
  const { row } = forecourtParts(b, S);
  const iy = ctx.heights.heightAt(row.x, row.z);
  const group = ctx.rootGroup('garage-forecourt', iy);
  const world = new Frame({ group, x: 0, z: 0, yaw: 0, y0: iy, fixedBox: ctx.fixedBox });
  forecourt(ctx, world, S, b, random, { bollardMat, rubber: tyreMat, enamel });
  f.group.attach(group); // merged with the garage, so what the two share is one mesh
  return f;
}

/** `mesh` in a colour of its own, by its vertices: for a material with `vertexColors`, which many colours share. */
function tinted(mesh: THREE.Mesh, colour: THREE.ColorRepresentation): THREE.Mesh {
  const c = new THREE.Color(colour);
  const n = mesh.geometry.getAttribute('position').count;
  mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return mesh;
}

/** The forecourt in world terms (a frame at the world origin, y0 the island's ground): concrete, the island, canopy, pumps and the price board. */
function forecourt(ctx: VillageContext, w: Frame, S: VillageShape, b: BuildingOf<'garage'>, random: Random, { bollardMat, rubber, enamel }: Record<'bollardMat' | 'rubber' | 'enamel', THREE.Material>): void {
  const { M } = ctx;
  const parts = forecourtParts(b, S); // where the placement list has them (villagePlaces.ts, #1228)
  // The row's frame: local x along it from the first pump, and local z across it, out to the bays each side.
  const { row } = parts;
  const turned = new THREE.Group();
  turned.position.set(row.x, 0, row.z);
  turned.rotation.y = row.yaw;
  w.group.add(turned);
  const r = new Frame({ group: turned, x: row.x, z: row.z, yaw: row.yaw, y0: w.y0, fixedBox: ctx.fixedBox });
  const along = (p: { x: number, z: number }): number => (p.x - row.x) * r.cos - (p.z - row.z) * r.sin;
  const xs = parts.pumps.map(along);
  const posts = parts.posts.map(along);
  // The concrete from the garage's front, with its ramps up to the lane and the street (garageCornerProps.ts).
  const slabMat = new THREE.MeshStandardMaterial({ map: M.concrete.map, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }); // (no slope factor: edge-on from the bridge or the car park it drew the slab over the wall in front of it, #1533)
  slabMat.userData.flat = true;
  if (S.corner) w.group.attach(forecourtSlab(S.corner, S.forecourt, ctx.heights.heightAt, slabMat));
  // The island: concrete with a kerb and yellow guards round each pump.
  r.box(row.half * 2, 0.16, 1.1, M.kerb, 0, 0.08, 0, 1);
  const colours = [{ grade: 'UNLEADED', band: '#2f8a46', price: '1.52', fuel: 'petrol' as const }, { grade: 'UNLEADED', band: '#2f8a46', price: '1.52', fuel: 'petrol' as const }, { grade: 'DIESEL', band: '#222', price: '1.58', fuel: 'diesel' as const }];
  skipDraws(random, BOLLARD_DRAWS); // what the guards' own texture drew: they are the garage's bollards' now
  const sideDirt = streamFor('pumpSides'); // the dirt splashed up the pumps, apart from the village's stream so nothing it deals moves
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcbe, roughness: 0.3, metalness: 0.8 });
  const lit = (tex: THREE.Texture, strength: number): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
    ctx.night.push({ mat, strength });
    return mat;
  };
  const body = 0xdcdcd4; // the pumps' case, the same on each
  // Two pumps of a grade have the same face, header and trim, so they share them (#2276).
  const gradeMats = (c: typeof colours[number]) => ({
    face: lit(pumpFaceTexture(c.grade, c.band, c.price), 0.35), header: lit(pumpHeaderTexture(c.band), 0.6),
    side: new THREE.MeshStandardMaterial({ map: pumpSideTexture(sideDirt, c.band), roughness: 0.45, metalness: 0.15 }),
  });
  const grades = new Map<string, ReturnType<typeof gradeMats>>();
  xs.forEach((px, i) => {
    const c = colours[i];
    const mats = grades.get(c.grade) ?? gradeMats(c);
    grades.set(c.grade, mats);
    const { face, header, side } = mats;
    r.box(0.7, 0.14, 0.45, M.kerb, px, 0.23, 0, 1); // the base it is bolted to
    r.box(0.6, 0.3, 0.4, M.gutter, px, 0.45, 0, 0.6); // the dark skirt
    tinted(r.box(0.56, 1.1, 0.36, enamel, px, 1.15, 0, 0.6), body);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) r.box(0.04, 1.1, 0.04, steel, px + sx * 0.29, 1.15, sz * 0.19, 0.6); // the corner trims
    r.box(0.64, 0.04, 0.44, steel, px, 0.6, 0, 0.6); // the trim between skirt and body, standing proud of both
    tinted(r.box(0.62, 0.28, 0.42, enamel, px, 1.84, 0, 0.6), body); // the head, its foot clear of the body's top
    tinted(r.box(0.66, 0.05, 0.46, enamel, px, 1.995, 0, 0.6), c.band); // and its cap
    for (const s of [-1, 1]) {
      const fz = s * 0.185;
      const about = s > 0 ? 0 : Math.PI;
      r.add(new THREE.PlaneGeometry(0.5, 0.75), face, px, 1.15, fz + s * 0.002).rotation.y = about;
      r.add(new THREE.PlaneGeometry(0.58, 0.14), header, px, 1.83, s * 0.212).rotation.y = about;
      r.add(new THREE.PlaneGeometry(0.31, 1.06), side, px + s * 0.293, 1.15, 0).rotation.y = (s * Math.PI) / 2;
    }
    // A holster, nozzle and hose on each side, on the pump's right-hand flank: the spout hangs in the holster and the hose runs from the
    // nozzle's back, down in a loop and into the pump's base. The last pump's are on its other flank (`o`), as the canopy's post stands close by this one.
    const o = i === xs.length - 1 ? -1 : 1;
    for (const s of [-1, 1]) {
      const hz = s * 0.09;
      const hx = px + o * (0.285 + 0.07);
      r.box(0.12, 0.26, 0.13, M.iron, px + o * (0.285 + 0.025), 0.95, hz, 0.6); // the holster, fixed to the side; the nozzle's body stands out of it, so no faces are level
      r.add(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 8), steel, hx, 0.92, hz); // the spout, in the holster
      tinted(r.box(0.07, 0.11, 0.05, enamel, hx + o * 0.01, 1.12, hz, 0.6), c.band); // the nozzle's body
      r.box(0.04, 0.03, 0.16, M.iron, hx + o * 0.01, 1.19, hz + s * 0.05, 0.6); // its grip, back towards the hose
      r.add(new THREE.TorusGeometry(0.03, 0.008, 6, 10), steel, hx, 1.19, hz + s * 0.13); // the swivel
      const run = [[hx, 1.15, hz + s * 0.13], [hx + o * 0.1, 0.8, hz + s * 0.15], [hx + o * 0.14, 0.4, hz + s * 0.12], [hx + o * 0.04, 0.3, hz + s * 0.04], [px + o * 0.27, 0.3, hz]];
      r.add(hoseGeometry(run, 0.026, { sag: 0, steps: 5, radial: 8, clamps: false }).hose, rubber, 0, 0, 0); // the kit's hose (#2238), through the points the curve took
    }
    r.solid(px, 0.95, 0, VILLAGE_SOLID.pump[0], 0.95, VILLAGE_SOLID.pump[1]);
    for (const at of [px - 0.55, px + 0.55]) if (!posts.some((q) => Math.abs(q - at) < 0.35)) bollard(r, bollardMat, at, 0, 0.7, 0.06); // a guard each side of the pump, but where a post's plinth is one
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 1.0), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(parts.pumps[i].x, w.y0 + 0.9, parts.pumps[i].z);
    proxy.rotation.y = row.yaw; // as far out each side of the island, so either bay reaches it
    proxy.userData.proxyId = `pump${i}`;
    ctx.pumpProxies.push({ id: `pump${i}`, fuel: c.fuel, mesh: proxy, grade: c.grade, ...parts.pumps[i] });
    ctx.root.add(proxy);
  });
  // The canopy: a flat roof on two columns with a deep fascia lit from inside and a row of lights underneath.
  const cy = CANOPY.y;
  const cw = (row.half + CANOPY.over) * 2;
  const cd = CANOPY.deep;
  r.box(cw - 1, 0.3, cd - 1, M.paint, 0, cy, 0, 2); // well inside the band, which it showed white through from down the lane (#1518)
  // A deep navy band round the roof's edge, the name on a lit panel in the middle of the long sides (at its own shape, not stretched along them).
  const navy = 0x1b2a44;
  // In two, over and under its yellow line, which it came through from down the lane when it ran behind it (#1518).
  for (const [from, to] of [[-0.31, -0.15], [-0.09, 0.31]]) tinted(r.box(cw + 0.04, to - from, cd + 0.04, enamel, 0, cy + (from + to) / 2, 0, 2), navy);
  const fascia = new THREE.MeshStandardMaterial({ map: fasciaTexture(random, { text: 'HOLLIS MOTORS', bg: '#1b2a44', fg: '#f2f2ee', accent: '#e8c23a', font: 'bold 92px Arial, Helvetica, sans-serif', width: 1536, height: 192 }), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0 });
  fascia.emissiveMap = fascia.map;
  overFrom(fascia, 2);
  ctx.night.push({ mat: fascia, strength: 0.7 });
  for (const s of [-1, 1]) r.add(new THREE.PlaneGeometry(4.64, 0.58), fascia, 0, cy, s * (cd / 2 + 0.045)).rotation.y = s > 0 ? 0 : Math.PI;
  r.add(new THREE.PlaneGeometry(4.64, 0.58), fascia, cw / 2 + 0.045, cy, 0).rotation.y = Math.PI / 2; // and on the end the street sees (#1520)
  r.box(cw + 0.1, 0.1, cd + 0.1, M.iron, 0, cy + 0.36, 0, 2);
  // The columns stand on a concrete plinth and are clad: a navy band at the height of a hand on the rail, a collar under the roof and a yellow and black
  // strip on the plinth, so they read as a built thing and not a pole (#386).
  const yellow = 0xe8c23a;
  for (const px of posts) {
    for (const [from, to] of [[-1, 0.85], [1.85, cy]]) r.box(0.34, to - from, 0.34, M.paint, px, (from + to) / 2, 0, 0.6); // sunk a metre, so it never floats where the land falls away, and none behind its cladding
    r.box(0.56, 0.5, 0.56, M.concrete, px, 0.25, 0, 1); // the plinth
    tinted(r.box(0.58, 0.08, 0.58, enamel, px, 0.54, 0, 0.6), yellow); // its yellow cap
    tinted(r.box(0.4, 1.1, 0.4, enamel, px, 1.35, 0, 0.6), navy); // the navy cladding
    r.box(0.44, 0.1, 0.44, M.iron, px, cy - 0.4, 0, 0.6); // the collar under the roof
    r.solid(px, cy / 2, 0, VILLAGE_SOLID.canopyPost, cy / 2, VILLAGE_SOLID.canopyPost);
  }
  // Lit panels hung under the band's bottom face (a closed box, so lights inside it are never seen), glowing after dark, so it is not black below: one
  // over each pump and a long strip along the roof each side of them.
  for (const px of xs) r.box(0.5, 0.05, 0.5, M.signGlow, px, cy - 0.345, 0, 0.6);
  for (const dz of [-1.6, 1.6]) r.box(cw - 1.6, 0.04, 0.4, M.signGlow, 0, cy - 0.34, dz, 0.6);
  tinted(r.box(cw + 0.08, 0.09, cd + 0.08, enamel, 0, cy - 0.12, 0, 0.6), yellow);
  // Painted on the slab at the land's height there: each bay's far line and sides, and a drain grating beyond (village.ts `forecourtMarkings`).
  const paintMat = M.groundPaint;
  const onGround = (px: number, pzz: number, lift: number): number => ctx.heights.heightAt(px, pzz) - w.y0 + lift;
  const marks = forecourtMarkings(S.v.garage, S.v.garage.pumps);
  for (const m of marks.lines) w.box(m.w, 0.012, m.d, paintMat, m.x, onGround(m.x, m.z, 0.08), m.z, 0.6);
  for (const m of marks.drains) w.box(m.w, 0.012, m.d, M.grating, m.x, onGround(m.x, m.z, 0.08), m.z, 0.6);
  // The price board on its post in the corner of the lane and the street, turned across it: one face up the lane and along the street, the other down the lane.
  const { x: bx, z: bz, yaw: turn } = parts.board;
  const by = ctx.heights.heightAt(bx, bz) - w.y0;
  w.box(0.12, 2.0, 0.12, M.iron, bx, by + 1.0, bz, 0.6); // the post stops at the board's foot, so it never shows through the text
  w.box(0.2, 0.2, 0.2, M.iron, bx, by + 0.1, bz, 0.6);
  const priceMat = new THREE.MeshStandardMaterial({
    map: priceBoardTexture(random, 'HOLLIS MOTORS', [{ label: 'UNLEADED', price: '1.52', band: '#2f8a46' }, { label: 'DIESEL', price: '1.58', band: '#333' }]),
    roughness: 0.5,
    emissive: 0xffffff,
    emissiveIntensity: 0,
  });
  priceMat.emissiveMap = priceMat.map;
  overFrom(priceMat, 2);
  ctx.night.push({ mat: priceMat, strength: 0.55 });
  w.box(1.1, 2.1, 0.12, M.iron, bx, by + 3.0, bz, 0.6).rotation.y = turn;
  for (const s of [-1, 1]) {
    const face = w.add(new THREE.PlaneGeometry(1.0, 2.0), priceMat, bx + Math.sin(turn) * s * 0.065, by + 3.0, bz + Math.cos(turn) * s * 0.065);
    face.rotation.y = s > 0 ? turn : turn + Math.PI;
  }
  w.solid(bx, by + 1.6, bz, VILLAGE_SOLID.board, 1.6, VILLAGE_SOLID.board);
}
