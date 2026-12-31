// Where Nether Thornby's fittings stand, as numbers (#1228): the street's furniture (the lamp posts, the signs, the phone box, the bus shelter, the
// green's bench and memorial, the benches and the oaks), the pub's, the shop's and the garage's things outside their walls, the car park's hedge and
// bays, the houses' sheds, cross gables and front gardens' posts, and the small farm's walls, piers, trough, barrels, pallets, churns and barn posts.
// The builder (villageProps.ts `buildVillage`, with villageBuildings.ts, villageHouses.ts, villageFurniture.ts and villageFarm.ts) stands its things on
// these, and the farm's list of placed things (farmPlacement.ts) lists the same, so the placement rules see them. Pure: no Three.js.
//
// Nothing here draws a random number the builder didn't: which bays the car park's three cars take is drawn in the drawing code after its textures, so
// each bay is listed by the largest car the draw can put in it.

import { pavementSkip, approachSignSpecs, noFootwaySigns, streetLimitSigns, frontDoorX, gardenHedges, hedgeCorners, laneGardenBox, FRONT_GARDEN, type VillageShape } from './village.ts';
import { piecesAlong, type WallSide } from './wallLay.ts';
import { HINGE_OFF, LATCH_GAP } from './gates.ts';
import { PARKED_SIZES } from './neighbourFarm.ts';
import type { KitThing } from './yardPlaces.ts';
import type { LimitFace } from './limitDiscs.ts';
import { CORNER_WALL } from './garageCorner.ts';
import { frameRect, frameWorld, quarterTurn, type Framed } from './buildingFrame.ts';
import { giveWayStand } from './aRoadFittings.ts';
import { laneGarden } from './laneGardens.ts';
import { streetTurnAt } from './villageFronts.ts';
import { busStops, inShelter, shelterSides, SHELTER } from './busStops.ts';
import { greenSpots, greenThings, GREEN_SOLID } from './villageGreen.ts';
import { homeHedges, streetGarden, FRONTS } from './streetGardens.ts';
import { postSign, roundTables } from './pubGarden.ts';
import { shopFrontThings } from './shopFront.ts';
import { carParkEdge, CAR_PARK_BOARD, CAR_PARK_WALL, type CarParkEdge } from './carPark.ts';

type Spot = { x: number; z: number };
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

const box = (kind: string, name: string, x: number, z: number, hx: number, hz: number, turn: number, solid: boolean, extra: Partial<KitThing> = {}): KitThing =>
  ({ kind, name, x, z, hx, hz, turn, solid, ...extra });

/** The designs `buildHouse` draws (villageHouses.ts); a home of any other is `buildCottage`'s. */
export const HOUSE_DESIGNS = ['thatched', 'gabled', 'bungalow', 'terrace', 'farmhouse'];

/** m: the colliders' half sizes, each the drawing code's (a pair is along x, then along z). */
export const VILLAGE_SOLID = {
  lamp: 0.14, signPost: 0.08, villageSign: [1.3, 0.9], phone: 0.5, bench: [0.9, 0.3], oak: 0.5,
  picnic: [1.0, 0.8], shelter: { w: SHELTER.w, d: SHELTER.d, over: SHELTER.over }, busFlag: 0.05,
  shed: [1.1, 0.85], gable: { w: 3.8, projection: 1.1 }, gatepost: 0.2, letterbox: 0.1,
  kitchen: [3.5, 1.5], pubBarrel: 0.34, aBoard: 0.3, pubSignPost: 0.13, roundTable: 0.42, gardenChair: 0.23, bay: { x: -2.4, half: 2.1 }, pillarBox: 0.3,
  tyres: 0.4, drum: 0.29, pump: [0.38, 0.28], canopyPost: 0.17, board: 0.1, carParkHedge: { over: 0.5, half: 0.4, out: 0.9 },
  pier: 0.3, trough: [0.95, 0.42], barrel: 0.3, churn: 0.2, barnPost: 0.1, leanTo: 4,
};

/** A local box in a building's frame as the list takes it: its middle in the world, and its half sizes swapped on a quarter turn, as `Frame.solid` does. */
function framed(b: Framed, kind: string, name: string, lx: number, lz: number, hx: number, hz: number): KitThing {
  const p = frameWorld(b, lx, lz);
  const quarter = quarterTurn(b.yaw).sin !== 0;
  return box(kind, name, p.x, p.z, quarter ? hz : hx, quarter ? hx : hz, 0, true);
}

// The street's furniture -------------------------------------------------------------------------------------------------------------------------------------------------

/** The lamp posts down the street, alternate sides, each `towards` the road's middle it lights; none where the pavement stops or on a building. */
export function lampSpots(S: VillageShape): Array<Spot & { towards: Spot }> {
  const out: Array<Spot & { towards: Spot }> = [];
  const lamps = S.closed ? 6 : Math.floor((S.road.length - 40) / 15);
  for (let k = 0; k < lamps; k++) {
    const i = 24 + k * 15;
    const p = S.road[Math.min(S.road.length - 2, i)];
    const side = k % 2 ? -1 : 1;
    const off = side * (S.curb - 0.35);
    const x = p.x + -p.tz * off;
    const z = p.z + p.tx * off;
    if (pavementSkip(S, side)(p) || S.builtAt(x, z, 0.3)) continue;
    out.push({ x, z, towards: { x: p.x, z: p.z } });
  }
  return out;
}

/** A speed limit sign as it is stood: what each face shows, whether it is a repeater, and the lamp post it is strapped to if it has no post of its own. */
export interface LimitSign { x: number; z: number; yaw: number; front: LimitFace; back?: LimitFace | null; repeater?: boolean; lamp?: Spot }

/** m: how far a repeater looks for a lamp post to be strapped to (#1529). */
const LAMP_REACH = 10;

/** The street's limit signs (`streetLimitSigns`), each repeater with the nearest lamp post on its own side within `LAMP_REACH` of where it would stand (the nearest of all may be across the road, #1537). */
export function limitSignSpots(S: VillageShape): LimitSign[] {
  const lamps = lampSpots(S);
  return streetLimitSigns(S).map((s) => {
    if (!s.repeater) return s;
    const far = (l: Spot): number => Math.hypot(l.x - s.x, l.z - s.z);
    const own = S.roadAt(s.x, s.z).side;
    const lamp = lamps.filter((l) => S.roadAt(l.x, l.z).side === own && far(l) <= LAMP_REACH).sort((a, b) => far(a) - far(b))[0];
    return lamp ? { ...s, lamp: { x: lamp.x, z: lamp.z } } : s;
  });
}

/** The give-way sign at the street's lane end (#2299), stood as the one at its A-road end is (aRoadFittings.ts `giveWayStand`), facing who comes out onto the lane; null with no bellmouth to stand it by. */
export function giveWaySpot(S: Pick<VillageShape, 'street' | 'laneMouth'>): Spot & { yaw: number } | null {
  const { bellmouth: bell, samples, halfWidth } = S.street;
  return bell ? giveWayStand({ mouth: S.laneMouth, out: { x: -samples[0].tx, z: -samples[0].tz }, halfWidth, bell }) : null;
}

/** The street's furniture as the list takes it, each by its collider. */
export function streetFurnitureThings(S: VillageShape): KitThing[] {
  const V = VILLAGE_SOLID;
  const out: KitThing[] = [];
  const post = (name: string, p: Spot, h: number): number => out.push(box('prop', `the village's ${name}`, p.x, p.z, h, h, 0, true));
  for (const p of lampSpots(S)) post('lamp post', p, V.lamp);
  out.push(box('prop', "the village's phone box", S.v.phone.x, S.v.phone.z, V.phone, V.phone, streetTurnAt(S, S.v.phone.x), true));
  const giveWay = giveWaySpot(S);
  if (giveWay) post('give-way sign', giveWay, V.signPost);
  const sh = V.shelter;
  for (const stop of busStops(S)) {
    const over = stop.side === 'north' ? ' across the street' : '';
    out.push(box('prop', `the village's bus shelter${over}`, stop.x, stop.z, sh.w / 2 + sh.over, sh.d / 2 + sh.over, stop.turn, true));
    const pad = SHELTER.slab;
    const slab = inShelter(stop, 0, (pad.front + pad.back) / 2);
    out.push(box('prop', `the village's bus shelter${over}'s slab`, slab.x, slab.z, pad.half, (pad.front - pad.back) / 2, stop.turn, false)); // to walk up on to
    out.push(box('prop', `the village's bus stop flag${over}`, stop.flag.x, stop.flag.z, V.busFlag, V.busFlag, 0, true));
  }
  const green = greenSpots(S);
  out.push(box('prop', "the village's bench on the green", green.bench.x, green.bench.z, V.bench[0], V.bench[1], green.bench.yaw, true));
  out.push(box('prop', "the village's memorial on the green", green.memorial.x, green.memorial.z, GREEN_SOLID.steps, GREEN_SOLID.steps, green.memorial.yaw, true));
  out.push(...greenThings(S));
  if (!S.closed) {
    out.push(box('prop', "the village's bench up the street", S.v.farBench.x, S.v.farBench.z, V.bench[0], V.bench[1], streetTurnAt(S, S.v.farBench.x), true));
    for (const s of approachSignSpecs(S.v)) {
      if (s.village) out.push(box('prop', "the village's sign on the lane", s.x, s.z, V.villageSign[0], V.villageSign[1], 0, true));
      else post('30 sign on the lane', s, V.signPost);
    }
    for (const s of limitSignSpots(S)) if (!s.lamp) post('20 sign', s, V.signPost);
    for (const s of noFootwaySigns(S)) post('no footway sign by the bridge', s, V.signPost);
  }
  for (const t of S.v.trees) post('oak', t, V.oak * t.scale);
  for (const t of S.v.pub.benches) out.push(box('prop', "the village's picnic table", t.x, t.z, V.picnic[0], V.picnic[1], 0, true));
  return out;
}

// The buildings' things outside their walls ------------------------------------------------------------------------------------------------------------------------------

/** A house's homes built by `buildCottage` (a design `buildHouse` doesn't draw) and by `buildHouse`: the street's cottages and the lane's houses, as the builder takes them. */
export function villageHomes(S: VillageShape): Array<{ b: VillageShape['buildings'][number] | VillageShape['laneBuildings'][number], house: boolean }> {
  return [...S.buildings.filter((b) => b.kind === 'cottage'), ...S.laneBuildings.filter((b) => b.kind !== 'barn')]
    .map((b) => ({ b, house: b.design !== undefined && HOUSE_DESIGNS.includes(b.design) }));
}

/** A cottage's shed at the bottom of its garden, where the garden is 4 m deep or more: local (x, z), or null. */
export function cottageShed(b: { halfX: number, halfZ: number }, depth: number): Spot | null {
  return depth >= 4 ? { x: b.halfX - 1.4, z: -b.halfZ - depth * 0.6 } : null;
}

/** A gabled house's cross gable: its local middle and half sizes (villageKit.ts `crossGable`, whose `solid` it is). */
export function crossGableBox(g: { x: number, w: number, projection: number, wallZ: number }): { x: number, z: number, hx: number, hz: number } {
  return { x: g.x, z: g.wallZ + g.projection / 2 - 0.1, hx: g.w / 2, hz: (g.projection + 0.2) / 2 };
}
/** The cross gable a gabled house has, as `buildHouse` gives it. */
export const gableOf = (b: { halfX: number, halfZ: number }): { x: number, w: number, projection: number, wallZ: number } =>
  ({ x: -b.halfX * 0.38, w: VILLAGE_SOLID.gable.w, projection: VILLAGE_SOLID.gable.projection, wallZ: b.halfZ });

/** A lane house's front garden posts: the gateposts each side of the gap opposite the door, and the letter box's post by the gate (local). */
export function frontGardenPosts(b: { design?: string, halfX: number, halfZ: number }): { gate: Spot[], letterbox: Spot } {
  const { depth, gap } = FRONT_GARDEN;
  const doorX = frontDoorX(b);
  const z = b.halfZ + depth;
  return { gate: [-1, 1].map((sign) => ({ x: doorX + sign * gap, z })), letterbox: { x: doorX + gap + 0.9, z: z - 0.5 } };
}

/** The pub's things outside its walls (local): the kitchen extension at the back, the barrels either side of the door, the A-board. */
export function pubParts(b: { halfZ: number }): { kitchen: Spot, barrels: Spot[], aBoard: Spot } {
  return { kitchen: { x: 0, z: -b.halfZ - 1.5 }, barrels: [-1, 1].map((sx) => ({ x: sx * 2.3, z: b.halfZ + 0.85 })), aBoard: { x: 3.2, z: b.halfZ + 1.1 } };
}

/** What #1543 stood outside the pub, each as its collider is: the sign's post by the pavement, and the round tables with their chairs. */
export function pubGardenThings(S: VillageShape): KitThing[] {
  if (!S.pub) return [];
  const V = VILLAGE_SOLID;
  const sign = postSign(S);
  return [
    box('prop', "the village's pub's sign by the pavement", sign.x, sign.z, V.pubSignPost, V.pubSignPost, sign.yaw, true),
    ...roundTables(S.pub).flatMap((t) => [
      box('prop', "the village's pub's round table", t.x, t.z, V.roundTable, V.roundTable, 0, true),
      ...t.chairs.map((c) => box('prop', "the village's pub's chair", c.x, c.z, V.gardenChair, V.gardenChair, c.yaw, true)),
    ]),
  ];
}

/** The same as rectangles: what an old farm left there goes out of them. */
export function pubGardenSolids(S: VillageShape): Rect[] {
  return pubGardenThings(S).map((t) => {
    const r = t.hx * (Math.abs(Math.cos(t.turn)) + Math.abs(Math.sin(t.turn)));
    return { minX: t.x - r, maxX: t.x + r, minZ: t.z - r, maxZ: t.z + r };
  });
}

/** The shop's things outside its walls (local) but what is for sale there (shopFront.ts): the bay window's sill and the pillar box. */
export function shopParts(b: { halfX: number, halfZ: number }): { bay: Spot, pillarBox: Spot } {
  const t = 0.3; // the walls' thickness
  return {
    bay: { x: VILLAGE_SOLID.bay.x, z: b.halfZ - t / 2 + 0.25 },
    pillarBox: { x: b.halfX, z: b.halfZ + 3.55 }, // on the corner of the paving, just behind the pavement (#1546): it stood on the grass past the end of it
  };
}

/** The garage's things outside its walls (local): the stack of tyres and the three oil drums. */
export function garageParts(b: { halfZ: number }): { tyres: Spot, drums: Spot[] } {
  return { tyres: { x: -7.9, z: b.halfZ + 0.45 }, drums: [0, 1, 2].map((i) => ({ x: 0.5 + i * 0.62 + (i === 2 ? 0.1 : 0), z: b.halfZ + 0.55 })) };
}

/** m: the forecourt's canopy: the middle of its roof over the island's ground, how far it goes past the island at each end, and how deep it is across it. */
export const CANOPY = { y: 4.4, over: 1.8, deep: 5.6 };

/** The forecourt's pumps, its canopy's two posts and the price board, in the world (the forecourt is built in a frame at the world's origin). */
export function forecourtParts(b: { pumps: { spots: readonly Spot[] } }, S: Pick<VillageShape, 'v'>): { pumps: Spot[], row: Framed & { half: number }, posts: Spot[], board: Spot & { yaw: number } } {
  const { spots } = b.pumps;
  const [first, last] = [spots[0], spots[spots.length - 1]];
  // The row in a frame of its own, its middle and its x from the first pump to the last (#1520: it runs down the forecourt).
  const yaw = Math.atan2(first.z - last.z, last.x - first.x);
  const row = { x: (first.x + last.x) / 2, z: (first.z + last.z) / 2, yaw, half: Math.hypot(last.x - first.x, last.z - first.z) / 2 + 1.6 };
  return { pumps: spots.map(({ x, z }) => ({ x, z })), row, posts: [-1, 1].map((s) => frameWorld(row, s * (row.half - 0.9), 0)), board: S.v.garage.board };
}

/** The garage's walls beside its slab (#1520, garageCorner.ts), each piece as its collider is. */
export function cornerWallThings(S: VillageShape): KitThing[] {
  return (S.corner?.walls ?? []).flatMap(({ sides, thick }) => piecesAlong(sides, CORNER_WALL.piece).map((p) => {
    const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
    const [along, across] = [p.length / 2, thick / 2];
    return box('wall', "the village's garage's forecourt wall", p.mx, p.mz, alongZ ? across : along, alongZ ? along : across, 0, true);
  }));
}

/** The posts of the signs by the forecourt's ways in and out (#1533, garageCorner.ts). */
export function forecourtSignThings(S: VillageShape): KitThing[] {
  return (S.corner?.signs ?? []).map((s) => box('prop', `the village's garage's ${s.name} sign`, s.x, s.z, VILLAGE_SOLID.signPost, VILLAGE_SOLID.signPost, 0, true));
}

/** What is solid at the garage, as rectangles: its building, the pumps' island, the canopy's posts, what stands by its front, its walls and its signs' posts, and the give-way sign's across the street's mouth (#2299). What was left there before it came goes out of them (`outOfSolid`). */
export function garageSolids(S: VillageShape): Rect[] {
  if (!S.garage) return [];
  const { row, board } = forecourtParts(S.garage, S);
  const quarter = Math.round(Math.sin(row.yaw)) !== 0;
  const isle = { hx: quarter ? 0.55 : row.half, hz: quarter ? row.half : 0.55 };
  const rect = (p: Spot, hx: number, hz: number): Rect => ({ minX: p.x - hx, maxX: p.x + hx, minZ: p.z - hz, maxZ: p.z + hz });
  const parts = garageParts(S.garage);
  const giveWay = giveWaySpot(S);
  return [
    ...(giveWay ? [rect(giveWay, VILLAGE_SOLID.signPost, VILLAGE_SOLID.signPost)] : []),
    S.garage.outer, rect(row, isle.hx, isle.hz), rect(board, 0.15, 0.15), ...[parts.tyres, ...parts.drums].map((p) => rect(frameWorld(S.garage, p.x, p.z), 0.4, 0.4)),
    ...[...cornerWallThings(S), ...forecourtSignThings(S)].map((w) => rect(w, w.hx ?? 0, w.hz ?? 0)),
  ];
}

/** m: a shop's walls, and how far the shelves stand out along the back of it and down the side away from its door (villageBuildings.ts `buildShop`). */
const SHOP_WALL = { thick: 0.3, shelf: 0.4, doorHalf: 0.55 };

/** What stands on the shop's floor (local): its counter's and its freezer's middles and half sizes, as `buildShop` makes them solid. */
export function shopFittings(b: { halfX: number }): { counter: { x: number, z: number, hx: number, hz: number }, freezer: { x: number, z: number, hx: number, hz: number } } {
  return { counter: { x: 2.3, z: -1.0, hx: 1.9, hz: 0.42 }, freezer: { x: -b.halfX + SHOP_WALL.thick + 1.0, z: 1.8, hx: 0.7, hz: 0.35 } };
}

/** The shop's walls as rectangles, its doorway open, with the shelves along the back and one side as part of theirs, and its counter and freezer: you can walk in and leave something on the floor. */
function shopWalls(b: NonNullable<VillageShape['shop']>): Rect[] {
  const { thick, shelf, doorHalf } = SHOP_WALL;
  const { halfX, halfZ } = b;
  const door = (typeof b.door === 'object' ? b.door.x - b.x : 0) * quarterTurn(b.yaw).cos; // along its front, in its own frame
  const wall = (x0: number, x1: number, z0: number, z1: number): Rect => frameRect(b, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2);
  return [
    wall(-halfX, halfX, -halfZ, -halfZ + thick + shelf), wall(-halfX, -halfX + thick + shelf, -halfZ, halfZ), wall(halfX - thick, halfX, -halfZ, halfZ),
    wall(-halfX, door - doorHalf, halfZ - thick, halfZ), wall(door + doorHalf, halfX, halfZ - thick, halfZ),
    ...Object.values(shopFittings(b)).map((p) => frameRect(b, p.x, p.z, p.hx, p.hz)),
  ];
}

/** What stands along the street that isn't the pub's or its ends' signs: what moved when the street was bent (#1537). */
const STREET_MOVED = /lamp post|phone box|bus shelter|bus stop flag|bench|memorial|oak|20 sign| on the green$/;

/**
 * What is solid along the village's street (#1537), as rectangles: each house, its garden's hedges, front, gateposts and bins (#1528), the shop, their sheds and parts, and the street's furniture and oaks. What was left
 * there while the street was straight goes out of them. The shop is only its `walls`, with its counter and freezer, for something small, as you can walk in, and `whole` for a bale.
 */
export function streetSolids(S: VillageShape): { walls: Rect[], whole: Rect[] } {
  const homes = S.buildings.filter((b) => b.kind === 'cottage');
  const rect = (corners: readonly (readonly number[])[]): Rect => {
    const [xs, zs] = [0, 1].map((k) => corners.map((c) => c[k]));
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  };
  const gardens = homes.flatMap((b) => [b.outer, ...homeHedges(S, b).map((p) => rect(hedgeCorners(b, p)))]); // you can walk all round the house, so what lies on its lawns stays
  const mine = new Set([...homes.map((b) => b.id), 'shop'].map((id) => `the village's ${id}'s`));
  const parts = buildingPartThings(S).filter((t) => mine.has(t.name.split(' ').slice(0, 3).join(' ')) || /pillar box/.test(t.name));
  const around = (t: { x: number, z: number, hx: number, hz: number, turn: number }): Rect => {
    const [c, s] = [Math.abs(Math.cos(t.turn)), Math.abs(Math.sin(t.turn))];
    const [hx, hz] = [t.hx * c + t.hz * s, t.hx * s + t.hz * c];
    return { minX: t.x - hx, maxX: t.x + hx, minZ: t.z - hz, maxZ: t.z + hz };
  };
  const [shelters, things] = [true, false].map((yes) => [...parts, ...streetFurnitureThings(S).filter((t) => STREET_MOVED.test(t.name))].filter((t) => /bus shelter/.test(t.name) === yes).map(around));
  // You can walk into a bus shelter (#1548), so for something small it is only its walls and its bench.
  const [bx, bz] = VILLAGE_SOLID.bench;
  const shelterSolids = busStops(S).flatMap((stop) => [...shelterSides(), { ...SHELTER.bench, hx: bx, hz: bz }].map((w) => around({ ...w, ...inShelter(stop, w.x, w.z), turn: stop.turn })));
  const rest = [...gardens, ...things];
  return { walls: [...rest, ...shelterSolids, ...(S.shop ? shopWalls(S.shop) : [])], whole: [...rest, ...shelters, ...(S.shop ? [S.shop.outer] : [])] };
}

/**
 * What is solid at the lane's houses (#1520), as rectangles: their walls, their gardens' hedges and gateposts, what stands in the gardens, and the signs by the lane there. What was
 * left there while it was her field goes out of them. Their lawns are no part of it, as a path leads round to each, and nor are the slabs a patio or the bins stand on: what you leave there stays (#2323).
 */
export function laneHouseSolids(S: VillageShape): Rect[] {
  const houses = S.laneBuildings.filter((b) => 'approach' in b && b.approach && b.design !== 'farmhouse');
  const rect = (corners: readonly (readonly number[])[]): Rect => {
    const [xs, zs] = [0, 1].map((k) => corners.map((c) => c[k]));
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  };
  const mine = new Set(houses.map((b) => `the village's ${b.id}'s`));
  const parts = buildingPartThings(S).filter((t) => mine.has(t.name.split(' ').slice(0, 3).join(' ')) && !t.name.endsWith('garden slab'));
  const signs = streetFurnitureThings(S).filter((t) => /sign (on the lane|by the bridge)$/.test(t.name));
  return [
    ...houses.map((b) => b.outer), // (the small farm's barn is one of them, and has no garden)
    ...houses.filter((b) => laneGardenBox(b, S.gardenDepth(b))).flatMap((b) => gardenHedges(b, S.gardenDepth(b)).map((p) => rect(hedgeCorners(b, p)))),
    ...[...parts, ...signs].map((t) => { // each square to the lane, its turn a quarter or none
      const quarter = Math.abs(Math.sin(t.turn)) > 0.5;
      const [hx, hz] = quarter ? [t.hz, t.hx] : [t.hx, t.hz];
      return { minX: t.x - hx, maxX: t.x + hx, minZ: t.z - hz, maxZ: t.z + hz };
    }),
  ];
}

/** A bay of a car park: see `carParkBays` (villageTextures.ts paints them). */
export interface Bay { x: number; z: number; w: number; d: number; row: 'north' | 'south'; disabled: boolean }
/** The width and depth of a standard bay and of a disabled bay's width, in metres (#542): 2.4 by 4.8, the disabled bay 3.6 wide with its own safety zone. */
export const BAY = { w: 2.4, d: 4.8, disabledW: 3.6, margin: 1 };

/**
 * The bays of a car park `wm` by `hm` metres, each { x, z, w, d, row, disabled } with its north-west corner at (x, z) from the car park's own: a row along the north edge
 * and a row along the south edge either side of the way in, `entry` = [x0, x1] metres from the west edge. The pub's door is past the east end, nearer the south row, so the
 * last bay of that is the disabled one, its hatched zone on the pub's side (#1536). It was at the north-west corner; the standard bay that is there now comes last, so that
 * each car the draw parks (`buildCarPark`) is where it was.
 */
export function carParkBays(wm: number, hm: number, entry: readonly number[] = [wm / 2 - 4.5, wm / 2 + 4.5]): Bay[] {
  const bays: Bay[] = [];
  const first = BAY.margin + BAY.disabledW - BAY.w;
  const bay = (x: number, row: Bay['row'], disabled = false): void => { bays.push({ x, z: row === 'north' ? 0.2 : hm - 0.2 - BAY.d, w: disabled ? BAY.disabledW : BAY.w, d: BAY.d, row, disabled }); };
  for (let x = first + BAY.w; x + BAY.w <= wm - BAY.margin; x += BAY.w) bay(x, 'north');
  const south = (from: number, to: number, badge: boolean): void => {
    for (let x = from; x + BAY.w <= to; x += BAY.w) bay(x, 'south', badge && x + 2 * BAY.w > to);
  };
  south(BAY.margin, entry[0] - 0.5, false);
  south(entry[1] + 0.5, wm - BAY.margin, true);
  bay(first, 'north');
  return bays;
}

/** The car park's bays a car may be parked in, each with its middle in the world (`buildCarPark` draws which three after its textures). */
export function carParkSpots(c: Rect & { entry: { minX: number, maxX: number } }): Array<Spot & { bay: Bay }> {
  const entryLocal = [c.entry.minX - c.minX, c.entry.maxX - c.minX];
  return carParkBays(c.maxX - c.minX, c.maxZ - c.minZ, entryLocal).filter((bay) => !bay.disabled)
    .map((bay) => ({ bay, x: c.minX + bay.x + bay.w / 2, z: c.minZ + bay.z + bay.d / 2 }));
}

/** The car park's wall, planted strip, way to the pub and board (carPark.ts, #1536). */
export function carParkEdgeOf(S: Pick<VillageShape, 'carPark' | 'pub'>): CarParkEdge {
  const c = S.carPark;
  if (!S.pub) throw new TypeError('a car park with no pub');
  return carParkEdge(c, carParkBays(c.maxX - c.minX, c.maxZ - c.minZ, [c.entry.minX - c.minX, c.entry.maxX - c.minX]), S.pub.outer.minX);
}

/** What is solid round the car park (#1536): each length of its wall and its piers as their colliders are, the handrail down to the pub and the board's posts. */
export function carParkThings(S: VillageShape): KitThing[] {
  const { walls, piers, rail, board } = carParkEdgeOf(S);
  const { thick, pier, piece } = CAR_PARK_WALL;
  const post = CAR_PARK_BOARD.post / 2;
  return [
    ...piecesAlong(walls, piece).map((p) => {
      const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
      return box('wall', "the village's car park wall", p.mx, p.mz, alongZ ? thick / 2 : p.length / 2, alongZ ? p.length / 2 : thick / 2, 0, true);
    }),
    ...piers.map((p) => box('wall', "the village's car park wall's pier", p.x, p.z, pier / 2, pier / 2, 0, true)),
    ...rail.slice(1).map((b, i) => box('fence', "the village's handrail down to the pub", (rail[i].x + b.x) / 2, b.z, (b.x - rail[i].x) / 2 + 0.045, 0.045, 0, true)),
    ...[-1, 1].map((s) => box('prop', "the village's car park board", board.x + s * CAR_PARK_BOARD.posts, board.z, post, post, 0, true)),
  ];
}

/** What is solid round the car park as rectangles, and each shrub in the strip along the road: what an old farm left there before it was built goes out of them. */
export function carParkSolids(S: VillageShape): Rect[] {
  const around = (p: Spot, hx: number, hz: number): Rect => ({ minX: p.x - hx, maxX: p.x + hx, minZ: p.z - hz, maxZ: p.z + hz });
  return [...carParkThings(S).map((t) => around(t, t.hx, t.hz)), ...carParkEdgeOf(S).shrubs.map((s) => around(s, s.h * 0.55, s.h * 0.55))];
}

/** The kinds of car the car park's draw can park (villageBuildings.ts `buildCarPark`). */
export const CAR_PARK_KINDS = ['tor', 'utv', 'tor'] as const;
/** The registrations of the Tors parked there, taken in turn: the farm deals nobody else one of them (farm/registrations.ts). */
export const CAR_PARK_REGS = ['BNW 214N', 'RHD 67S', 'TCL 583X'];

/** A street house's front, its gateposts and its bins (#1528); none for any other. Its side and back hedges are listed with the lane's (farmPlacement.ts). */
function streetGardenThings(S: VillageShape, b: VillageShape['buildings'][number] | VillageShape['laneBuildings'][number]): KitThing[] {
  const g = b.kind === 'cottage' ? streetGarden(S, b) : null;
  if (!g) return [];
  const mine = `the village's ${b.id}'s`;
  const { post } = FRONTS[g.kind];
  const turned = (kind: string, name: string, p: { x: number, z: number, hx: number, hz: number, turn: number }): KitThing => {
    const w = frameWorld(b, p.x, p.z);
    return box(kind, `${mine} ${name}`, w.x, w.z, p.hx, p.hz, p.turn, true); // (a half turn leaves a box as it is)
  };
  return [
    ...g.pieces.map((p) => turned(g.kind === 'hedge' ? 'hedge' : g.kind === 'stone' || g.kind === 'brick' ? 'wall' : 'fence', `front ${g.kind}`, p)),
    ...g.gates.flatMap((q) => q.posts.map((p) => turned('gate', 'front gatepost', { ...p, hx: post / 2, hz: post / 2, turn: q.turn }))),
    ...g.bins.map((t) => framed(b, 'prop', `${mine} wheelie bin`, t.x, t.z, t.hx, t.hz)),
  ];
}

/** The buildings' things outside their walls, and the car park's hedge and bays, as the list takes them, each by its collider. */
export function buildingPartThings(S: VillageShape): KitThing[] {
  const V = VILLAGE_SOLID;
  const out: KitThing[] = [];
  for (const { b, house } of villageHomes(S)) {
    out.push(...streetGardenThings(S, b));
    if (!house) {
      const shed = cottageShed(b, S.gardenDepth(b));
      if (shed) out.push(framed(b, 'prop', `the village's shed behind ${b.id}`, shed.x, shed.z, V.shed[0], V.shed[1]));
      continue;
    }
    if ('design' in b && b.design === 'gabled') {
      const g = crossGableBox(gableOf(b));
      out.push(framed(b, 'building', `the village's ${b.id}'s cross gable`, g.x, g.z, g.hx, g.hz));
    }
    if ('approach' in b && b.approach && b.design !== 'farmhouse') {
      const posts = frontGardenPosts(b);
      for (const p of posts.gate) out.push(framed(b, 'gate', `the village's ${b.id}'s front gatepost`, p.x, p.z, V.gatepost / 2, V.gatepost / 2));
      out.push(framed(b, 'prop', `the village's ${b.id}'s letter box`, posts.letterbox.x, posts.letterbox.z, V.letterbox / 2, V.letterbox / 2));
      const garden = laneGarden(b, S.gardenDepth(b));
      // The level slabs its bins and its patio stand on, which you step up onto.
      for (const { r, level } of garden?.flags ?? []) if (level) out.push(framed(b, 'prop', `the village's ${b.id}'s garden slab`, (r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2, (r.maxX - r.minX) / 2, (r.maxZ - r.minZ) / 2));
      for (const t of garden?.things ?? []) out.push({ ...framed(b, t.tree ? 'tree' : 'prop', `the village's ${b.id}'s garden ${t.kind}`, t.x, t.z, t.hx, t.hz), ...(t.tree ? { house: b.id } : {}) });
    }
  }
  if (S.pub) {
    const pub = pubParts(S.pub);
    out.push(framed(S.pub, 'building', "the village's pub's kitchen", pub.kitchen.x, pub.kitchen.z, V.kitchen[0], V.kitchen[1]));
    for (const p of pub.barrels) out.push(framed(S.pub, 'prop', "the village's pub's barrel", p.x, p.z, V.pubBarrel, V.pubBarrel));
    out.push(framed(S.pub, 'prop', "the village's pub's A-board", pub.aBoard.x, pub.aBoard.z, V.aBoard, V.aBoard));
    out.push(...pubGardenThings(S));
  }
  if (S.shop) {
    const shop = shopParts(S.shop);
    out.push(framed(S.shop, 'building', "the village's shop's bay window", shop.bay.x, shop.bay.z, V.bay.half + 0.1, 0.3));
    for (const t of shopFrontThings(S.shop)) out.push(framed(S.shop, 'prop', `the village's shop's ${t.name}`, t.x, t.z, t.hx, t.hz));
    out.push(framed(S.shop, 'prop', "the village's pillar box", shop.pillarBox.x, shop.pillarBox.z, V.pillarBox, V.pillarBox));
  }
  if (!S.garage) return out;
  const garage = garageParts(S.garage);
  out.push(framed(S.garage, 'prop', "the village's garage's tyres", garage.tyres.x, garage.tyres.z, V.tyres, V.tyres));
  for (const p of garage.drums) out.push(framed(S.garage, 'prop', "the village's garage's oil drum", p.x, p.z, V.drum, V.drum));
  const fc = forecourtParts(S.garage, S);
  const turned = Math.round(Math.sin(fc.row.yaw)) !== 0;
  for (const p of fc.pumps) out.push(box('prop', "the village's petrol pump", p.x, p.z, V.pump[turned ? 1 : 0], V.pump[turned ? 0 : 1], 0, true));
  for (const p of fc.posts) out.push(box('prop', "the village's forecourt canopy's post", p.x, p.z, V.canopyPost, V.canopyPost, 0, true));
  out.push(box('prop', "the village's price board", fc.board.x, fc.board.z, V.board, V.board, 0, true));
  out.push(...cornerWallThings(S), ...forecourtSignThings(S));
  const c = S.carPark;
  const h = V.carParkHedge;
  out.push(...carParkThings(S));
  out.push(box('hedge', "the village's car park hedge", (c.minX + c.maxX) / 2, c.minZ - h.out, (c.maxX - c.minX) / 2 + h.over, h.half, 0, true));
  const sizes = CAR_PARK_KINDS.map((k) => PARKED_SIZES[k]).filter((s) => !!s);
  const hw = Math.max(...sizes.map((s) => s.hw));
  const hl = Math.max(...sizes.map((s) => s.hl));
  for (const p of carParkSpots(c)) out.push(box('vehicle', "the village's car park bay, with the largest car it may hold", p.x, p.z, hw, hl, 0, true));
  return out;
}

// The small farm ---------------------------------------------------------------------------------------------------------------------------------------------------------

/** The small farm as the village's layout has it: its yard, wall and gateway, and its house. */
type SmallFarm = NonNullable<VillageShape['v']['approach']>['farm'];

/**
 * The yard's two drystone runs, as `buildFarmYard` lays them: the north and south walls running on to the outside of each corner, and the east and west
 * walls (the west with its gateway) 2 cm lower, so the copings never lie in one plane. `h` is each run's height.
 */
export function smallFarmWallRuns(farm: SmallFarm): Array<{ sides: WallSide[], h: number }> {
  const y = farm.yard;
  const gz = farm.gateway.z;
  const half = farm.gateway.width / 2;
  const past = (farm.wall + 0.16) / 2;
  return [
    { sides: [{ from: [y.minX - past, y.minZ], to: [y.maxX + past, y.minZ] }, { from: [y.minX - past, y.maxZ], to: [y.maxX + past, y.maxZ] }], h: farm.wallHeight },
    {
      sides: [{ from: [y.maxX, y.maxZ], to: [y.maxX, y.minZ] }, { from: [y.minX, gz - half - 0.3], to: [y.minX, y.minZ] }, { from: [y.minX, y.maxZ], to: [y.minX, gz + half + 0.3] }],
      h: farm.wallHeight - 0.02,
    },
  ];
}
/** m: the longest piece of the yard's wall. */
export const SMALL_FARM_PIECE = 6;

/** A thing in the yard as its collider has it: its middle, its half sizes before it is turned, its height and its turn. */
export interface YardThing extends Spot { hx: number; hz: number; h: number; yaw: number }

/** The name on the small farm's board (#1514). */
export const SMALL_FARM_NAME = 'Lane End Farm';
/** m: the name board's size, and how far up its middle is. */
export const SMALL_FARM_BOARD = { w: 1.8, h: 0.5, y: 0.98 };
/** The vehicle left in the small farm's yard, the Tor pick-up (#1514), and its half width, half length and height, m: fitted to the model, where `PARKED_SIZES` leaves a third of a metre at each end. */
export const SMALL_FARM_PARKED = { kind: 'tor', hw: 0.9, hl: 1.88, h: 1.92, reg: 'KRP 52N' };

/**
 * The yard's things: the gateway's piers, the trough, the barrels, the pallets (a tall stack, a short one and one on its side against the south wall), the milk churns by the
 * farmhouse door, the vehicle backed up to the barn east of its doors, and the name board on the wall's lane face north of the gateway, the left as you drive in.
 */
export function smallFarmYardSpots(farm: SmallFarm): {
  piers: Spot[], trough: Spot, barrels: Spot[], pallets: { tall: YardThing, short: YardThing, leaning: YardThing }, churns: Spot[], parked: YardThing, board: Spot & { yaw: number },
} {
  const y = farm.yard;
  const gz = farm.gateway.z;
  const half = farm.gateway.width / 2;
  const { house, barn } = farm;
  const size = SMALL_FARM_PARKED;
  const south = y.maxZ - farm.wall / 2;
  return {
    piers: [{ x: y.minX, z: gz - half - 0.3 }, { x: y.minX, z: gz + half + 0.3 }],
    trough: { x: y.minX + 9, z: y.minZ + 0.9 },
    barrels: [0, 1, 2].map((k) => ({ x: y.maxX - 3 - k * 0.75, z: y.minZ + 1.2 + (k % 2) * 0.3 })),
    pallets: {
      tall: { x: y.maxX - 1.75, z: south - 1.05, hx: 0.68, hz: 0.58, h: 0.66, yaw: 0.14 },
      short: { x: y.maxX - 3.45, z: south - 0.95, hx: 0.63, hz: 0.53, h: 0.26, yaw: -0.22 },
      leaning: { x: y.maxX - 5.3, z: south - 0.17, hx: 0.6, hz: 0.17, h: 0.98, yaw: 0 },
    },
    churns: [0, 1].map((k) => ({ x: house.x + 2.2 + k * 0.5, z: house.z + house.halfZ + 0.5 })),
    parked: { x: barn.x + 10.4, z: barn.z - barn.halfZ - 0.75 - size.hl, hx: size.hw, hz: size.hl, h: size.h, yaw: Math.PI + 0.09 },
    board: { x: y.minX - farm.wall / 2, z: gz - half - 0.6 - 0.25 - SMALL_FARM_BOARD.w / 2, yaw: -Math.PI / 2 },
  };
}

/** m: the longest piece of the garden's wall: each run of it is one, on ground that is level. */
export const GARDEN_PIECE = 8;
/** m: the farmhouse's front garden (#1513): how far its wall stands out from the house's front and its ends, the wall's height and thickness, and the gate's posts and opening. */
const GARDEN_WALL = { out: 3.5, side: 0.5, back: 0.7, high: 0.72, thick: 0.36, post: 0.24, postHigh: 1.05, opening: 1.24 };

/**
 * The farmhouse's front garden (#1513): its wall's runs along their middles, across the front with a gap for the gate opposite the door and in to the house's ends, and the two `sides` that join them; the gateposts, west
 * then east; the gate, hung on the west one and hooked back open towards the house (`yaw`), with the box it keeps you out of; and the ground `inside` the wall and to its `outside`.
 */
export function smallFarmGarden(farm: SmallFarm): {
  x: number, front: number, height: number, thick: number, runs: WallSide[], sides: WallSide[], posts: Spot[], post: number, postHeight: number,
  gate: Spot & { len: number, off: number, yaw: number, box: Spot & { hx: number, hz: number } }, inside: Rect, outside: Rect,
} {
  const W = GARDEN_WALL;
  const { x, z, halfX, halfZ } = farm.house;
  const front = z + halfZ;
  const [west, east, line, back] = [x - halfX - W.side, x + halfX + W.side, front + W.out, front - W.back];
  const t = W.thick / 2;
  const postAt = (W.opening + W.post) / 2;
  const end = postAt + W.post / 2 - 0.05; // the wall runs 5 cm into its posts
  const o = t + 0.02; // the front and the returns run 2 cm past the outside of each corner, and the sides, laid lower, stop in the middle of it: no two faces in one plane
  const runs: WallSide[] = [
    { from: [x - halfX + 0.02, back], to: [west - o, back] }, { from: [west - o, line], to: [x - end, line] },
    { from: [x + end, line], to: [east + o, line] }, { from: [east + o, back], to: [x + halfX - 0.02, back] },
  ];
  const sides: WallSide[] = [{ from: [west, back], to: [west, line] }, { from: [east, line], to: [east, back] }];
  const len = W.opening - HINGE_OFF - LATCH_GAP;
  const hinge = { x: x - W.opening / 2 + HINGE_OFF, z: line };
  const yaw = Math.PI / 2 + 0.06; // a little past square, back against the lawn
  const at = { x: hinge.x + (Math.cos(yaw) * len) / 2, z: hinge.z - (Math.sin(yaw) * len) / 2 };
  return {
    x, front, height: W.high, thick: W.thick, runs, sides, posts: [-1, 1].map((s) => ({ x: x + s * postAt, z: line })), post: W.post, postHeight: W.postHigh,
    gate: { ...hinge, len, off: HINGE_OFF, yaw, box: { ...at, hx: 0.06, hz: len / 2 } },
    inside: { minX: west + t, maxX: east - t, minZ: back + t, maxZ: line - t }, outside: { minX: west - t, maxX: east + t, minZ: back - t, maxZ: line + t },
  };
}

/** The posts of the barn's lean-to cart shed at its east end (local): along its outer edge, at each end and the middle. */
export function barnLeanToPosts(b: { halfX: number, halfZ: number }): Spot[] {
  const px = b.halfX + VILLAGE_SOLID.leanTo - 0.2;
  return [-b.halfZ + 0.4, 0, b.halfZ - 0.4].map((z) => ({ x: px, z }));
}

/** The small farm as the list takes it: its wall by each piece's collider, the piers, the yard's things (owned by the yard) and the barn's lean-to posts. */
export function smallFarmThings(S: VillageShape): KitThing[] {
  const farm = S.v.approach?.farm;
  if (!farm) return [];
  const V = VILLAGE_SOLID;
  const out: KitThing[] = [];
  const across = (farm.wall + 0.16) / 2;
  for (const run of smallFarmWallRuns(farm)) {
    for (const p of piecesAlong(run.sides, SMALL_FARM_PIECE)) {
      const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
      out.push(box('wall', "the small farm's yard wall", p.mx, p.mz, alongZ ? across : p.length / 2, alongZ ? p.length / 2 : across, 0, true));
    }
  }
  const s = smallFarmYardSpots(farm);
  for (const p of s.piers) out.push(box('wall', "the small farm's gatepier", p.x, p.z, V.pier, V.pier, 0, true, { gate: true }));
  const yard = { owner: farm.yard };
  out.push(box('prop', "the small farm's trough", s.trough.x, s.trough.z, V.trough[0], V.trough[1], 0, true, yard));
  for (const p of s.barrels) out.push(box('prop', "the small farm's barrel", p.x, p.z, V.barrel, V.barrel, 0, true, yard));
  for (const p of Object.values(s.pallets)) out.push(box('prop', "the small farm's pallets", p.x, p.z, p.hx, p.hz, p.yaw, true, yard));
  out.push(box('vehicle', "the small farm's parked pick-up", s.parked.x, s.parked.z, s.parked.hx, s.parked.hz, s.parked.yaw, true, yard));
  const g = smallFarmGarden(farm);
  for (const p of piecesAlong([...g.runs, ...g.sides], GARDEN_PIECE)) {
    const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
    const half = (g.thick + 0.08) / 2;
    out.push(box('wall', "the small farmhouse's garden wall", p.mx, p.mz, alongZ ? half : p.length / 2, alongZ ? p.length / 2 : half, 0, true, yard));
  }
  for (const p of g.posts) out.push(box('gate', "the small farmhouse's garden gatepost", p.x, p.z, g.post / 2, g.post / 2, 0, true, yard));
  out.push(box('gate', "the small farmhouse's garden gate, hooked back open", g.gate.box.x, g.gate.box.z, g.gate.box.hx, g.gate.box.hz, 0, true, yard));
  for (const p of s.churns) out.push(box('prop', "the small farm's milk churn", p.x, p.z, V.churn, V.churn, 0, true));
  const barn = S.laneBuildings.find((b) => b.kind === 'barn');
  if (barn) for (const p of barnLeanToPosts(barn)) out.push(framed(barn, 'prop', "the small farm's barn's lean-to post", p.x, p.z, V.barnPost, V.barnPost));
  return out;
}

/** Everything of the village's the list takes from here: the street's furniture, the buildings' things outside their walls and the small farm. */
export function villageThings(S: VillageShape): KitThing[] {
  return [...streetFurnitureThings(S), ...buildingPartThings(S), ...smallFarmThings(S)];
}
