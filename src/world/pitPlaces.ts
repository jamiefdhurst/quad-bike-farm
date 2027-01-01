// Where the Old Pit's relics stand (#1229), pure: no Three.js. quarryProps.ts `buildSite` deals the fence round the lip, the container, the screening
// plant and its cabin, the excavator, the drums and tyres by the pond and the dead trees at the rim from the pit's own stream through `pitSiteDeal`,
// making each one's materials (which draw from the same stream) where `makers` says; the placement list (farmPlacement.ts) deals the same with those
// draws taken by `skippedMakers`, so it has the very things the builder stands (tests/pitListDealt.test.js).

import { plantSite, plantPoint, plantFootprints, excavatorFootprint, inPlantsWay, secondLegs, conveyorBoxes, EXCAVATOR_BOXES, PLANT, type PlantSite } from './plantSite.ts';
import { KEPT, meets, stepClear, type Footprint } from './pitWay.ts';
import { CONTAINER_SIZE, HARDSTANDING, framePoint, excavatorGrowth, drumWeeds, containerDressing } from './pitGrowth.ts';
import { relicScrub, scrubOk } from './pitScrub.ts';
import { skipDraws } from './lanePlaces.ts';
import { oldPaintDraws, rustDraws, takeOldPlantDraws } from './pitOldDraws.ts';
import { streamFor } from './propStreams.ts';
import { quarryPlants, type Quarry } from './quarry.ts';
import type { KitThing } from './yardPlaces.ts';

type XZ = { x: number, z: number };
type Random = () => number;
const TAU = Math.PI * 2;

/** A place `scatterClear` dealt: where, its radius and which of the count it is. */
export interface ClearSpot { x: number; z: number; r: number; i: number }

/** m: a steel drum's radius and height, and a tyre's radius and width (quarryDebris.ts draws them). */
export const DRUM = { radius: 0.295, height: 0.88 };
export const TYRE = { radius: 0.312, width: 0.2 };

/** m: the site cabin's length, width, floor and roof (siteCabinModel.ts builds it). */
export const CABIN = { length: 3.6, width: 2.4, floor: 0.47, top: 2.65 };

/** Where the cabin's clutter is left outside (siteCabinModel.ts `buildClutter`), in its frame (+z out from its door side): the bucket, the chair and the table. */
export const CABIN_CLUTTER = { bucket: { x: 0.3, z: CABIN.width / 2 + 1.5, r: 0.2 }, chair: { x: -1.35, z: CABIN.width / 2 + 0.7, r: 0.45 }, table: { x: -0.35, z: CABIN.width / 2 + 1.0, r: 0.55 } };

/**
 * Deals `count` places from `pick()` (each `{ x, z }`), each with the radius `radius(i)`, keeping those `ok(x, z)` allows and not within `gap` of
 * another (the ones already in `existing` included). Gives up on a place after `tries` goes, so it may return fewer.
 */
export function scatterClear(
  count: number,
  { pick, radius, ok = () => true, existing = [], gap = 0.1, tries = 24 }: {
    pick: (i: number) => { x: number, z: number }, radius: (i: number) => number, ok?: (x: number, z: number) => boolean,
    existing?: ReadonlyArray<{ x: number, z: number, r: number }>, gap?: number, tries?: number,
  },
): ClearSpot[] {
  const placed: Array<{ x: number, z: number, r: number }> = [...existing];
  const fresh: ClearSpot[] = [];
  for (let i = 0; i < count; i++) {
    const r = radius(i);
    for (let t = 0; t < tries; t++) {
      const p = pick(i);
      if (!ok(p.x, p.z) || placed.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + r + gap)) continue;
      const spot = { x: p.x, z: p.z, r, i };
      placed.push(spot);
      fresh.push(spot);
      break;
    }
  }
  return fresh;
}

/** How many strands of barbed wire each span of the pit's fence has (kits/fencing.ts `WIRE_FENCE.strands`), each drawing its sag. */
export const FENCE_STRANDS = 3;

/**
 * How many numbers each of buildSite's makings draws from the pit's stream on the farm's own layout, and how many the pit's plants once drew before it.
 * tests/pitHillWoodPlaces.test.js counts each, and names the new count if one changes. Another farm's pit takes a few more or fewer of most of them, so
 * the placement list takes what each really does there (`takeOldPlantDraws`, `skippedMakers`) and not these.
 */
export const PIT_DRAWS = {
  beforeSite: 5245, // pitOldDraws.ts `takeOldPlantDraws`
  site: 3177, // the timber, the two rusts and the fence's wire (quarryProps.ts buildSite)
  container: 1908, // its materials
  containerDents: 2, // after its near side, the two dents in it
  plant: 14954, // its materials
  cabin: 1852, // its materials
  excavator: 1201, // its materials
  debris: 70, // the drums' and the tyre's materials
};

/** What `pitSiteDeal` stops for, so the builder makes each piece's materials from the stream where it always has (the list skips their draws). */
export interface PitMakers {
  site(): void;
  /** The container's materials and its model, which draws which side is nearer the gate: returns it (1 or -1). */
  container(): number;
  plant(): void;
  cabin(): void;
  excavator(): void;
  debris(): void;
}

/** A post of the pit's fence: where, its turn round the pit, whether it has gone, its leans and its height. */
export interface PitFencePost extends XZ { a: number; gone: boolean; lean: number; lean2: number; h: number }

/** Everything buildSite deals from the pit's stream. */
export interface PitSiteDeal {
  posts: PitFencePost[];
  /** Each span with its wire, between two posts both standing and no more than 9 m apart: its slack and each strand's sag draw. */
  spans: Array<{ a: PitFencePost; b: PitFencePost; slack: number; sags: number[] }>;
  /** The two danger signs: where each stands, and its turn and tilt draws. */
  signs: Array<XZ & { turn: number; tilt: number }>;
  container: { at: XZ; turn: number; side: number };
  plant: PlantSite | null;
  cabin: { at: XZ; turn: number } | null;
  excavator: { at: XZ; turn: number };
  debris: {
    pallets: Array<ClearSpot & { yaw: number }>;
    stacks: Array<ClearSpot & { n: number; tyres: Array<{ jx: number; jz: number; yaw: number }> }>;
    drums: Array<ClearSpot & { yaw: number }>;
    sideDrums: Array<ClearSpot & { yaw: number }>;
    tyres: Array<ClearSpot & { tilt: number; yaw: number }>;
    rolledDrums: Array<ClearSpot & { yaw: number }>;
    rolledTyres: Array<ClearSpot & { yaw: number }>;
  } | null;
  deadTrees: Array<XZ & { lean: number; h: number; yaw: number }>;
}

/** The pit's own deal of a random stream: a spot on the floor or the rim, found by trying. */
function findSpot<P>(tries: number, ok: (p: P) => boolean, pick: () => P): P | null {
  for (let i = 0; i < tries; i++) {
    const p = pick();
    if (ok(p)) return p;
  }
  return null;
}

/**
 * buildSite's deal, in the order it has always drawn (#1229): the fence's posts and spans and its signs' turns, the container off the gate, the plant
 * (where the pit was dealt it) and its cabin, the excavator, the drums and tyres round a spot by the pond, and the dead trees at the rim. `makers`
 * makes (or, for the list, skips) each piece's materials where they come in the stream.
 */
export function pitSiteDeal(quarry: Quarry, groundY: (x: number, z: number) => number, random: Random, makers: PitMakers): PitSiteDeal {
  makers.site();
  // The fence: posts every few metres round the lip, open where the road comes in and the climb goes over it.
  const posts: PitFencePost[] = [];
  const N = 64;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + (random() - 0.5) * 0.04;
    const p = quarry.frameAt(a, quarry.rimAt(a) + 2.4);
    if (quarry.fenceOpen(a, p.x, p.z)) continue;
    posts.push({ ...p, a, gone: random() < 0.16, lean: (random() - 0.5) * 0.45, lean2: (random() - 0.5) * 0.3, h: 1.15 + random() * 0.3 });
  }
  const spans: PitSiteDeal['spans'] = [];
  for (let i = 0; i < posts.length; i++) {
    const a = posts[i];
    const b = posts[(i + 1) % posts.length];
    if (!a || !b || a.gone || b.gone || Math.hypot(b.x - a.x, b.z - a.z) > 9) continue;
    const slack = random() < 0.12 ? 0.4 : 0;
    spans.push({ a, b, slack, sags: Array.from({ length: FENCE_STRANDS }, () => random()) });
  }
  // The danger signs, each on a post of its own just outside the lip: where the road comes in, and over the pond.
  const road0 = quarry.pit.road;
  const signs = [road0.from + road0.dir * 0.35, Math.atan2(quarry.pond.z - quarry.pit.z, quarry.pond.x - quarry.pit.x) - quarry.pit.yaw].map((a) => ({
    ...quarry.frameAt(a, quarry.rimAt(a) + 3.4), turn: random(), tilt: random(),
  }));
  random(); // the third sign's, gone with the lane entrance's signs (#1002)
  random();

  // The container: in the field a little off the gate.
  const way = quarry.way;
  const [wx = NaN, wz = NaN] = way.inward;
  const offGate = (along: number, inward: number): XZ => ({ x: way.x - wz * -along + wx * inward, z: way.z + wx * -along + wz * inward });
  const hut = findSpot(400, (p) => quarry.plantOk(p.x, p.z, 8) && Math.hypot(p.x - way.x, p.z - way.z) > 14, () => offGate(10 + random() * 24, 12 + random() * 14)) ?? offGate(18, 18);
  const hutYaw = (random() - 0.5) * 0.7;
  const side = makers.container();
  const container = { at: hut, turn: hutYaw, side };

  // The plant where the pit was dealt it, and its cabin on the pad's far side from the generator, or behind the hopper.
  // All of this is dealt against the pit as it was first dealt (`quarry.was`), so that where something was moved off the climb (#1591) the rest draws the
  // numbers it always did; `clearClimb` then moves only what is in the way.
  const was = quarry.was;
  const onFloor = (x: number, z: number): boolean => {
    const p = quarry.polar(x, z);
    return p.s < quarry.floorEdge(p.a) - 1.5 && quarry.waterAt(x, z) === 0 && quarry.roadNear(x, z).d > quarry.roadHalf + 3 && was.heapRise(x, z) < 0.05;
  };
  const plant = plantSite({ ...quarry, pit: was.pit }, groundY);
  let cabin: PitSiteDeal['cabin'] = null;
  if (plant) {
    makers.plant();
    cabin = cabinSpots(plant).find(({ at }) => [[0, 0], [2.2, 2.2], [-2.2, 2.2], [2.2, -2.2], [-2.2, -2.2]].every(([ox = NaN, oz = NaN]) => onFloor(at.x + ox, at.z + oz))) ?? null;
    if (cabin) makers.cabin();
  }

  // The excavator: by the plant's hopper if the plant has room for it, else on the floor where the first road comes down, nose to the wall.
  const road = quarry.pit.road;
  const endA = road.from + road.dir * road.sweep;
  const floorAt = (a: number, back: number): XZ => quarry.frameAt(a, quarry.floorEdge(a) - back);
  const fallback = findSpot(300, (p) => !was.pit.heaps.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < m.r + 4) && quarry.waterAt(p.x, p.z) === 0 && quarry.roadNear(p.x, p.z).d > 7, () => floorAt(endA - road.dir * (0.3 + random() * 0.4), 10 + random() * 6)) ?? floorAt(endA - road.dir * 0.5, 12);
  const dig = plant?.dig ?? fallback;
  const turn = plant?.dig ? plant.dig.turn : Math.atan2(quarry.pit.x - dig.x, quarry.pit.z - dig.z) + Math.PI + (random() - 0.5) * 0.6 - Math.PI / 2;
  makers.excavator();
  const excavator = { at: { x: dig.x, z: dig.z }, turn };

  // Drums and tyres dumped by the pond with a pallet, none overlapping, and a drum and a tyre rolled off down the slope.
  let debris: PitSiteDeal['debris'] = null;
  const pond = quarry.pond;
  const rim = (r: number): XZ => ({ x: pond.x + Math.cos(r) * pond.rx * 1.25, z: pond.z + Math.sin(r) * pond.rz * 1.25 });
  const dirToCentre = Math.atan2(quarry.pit.z - pond.z, quarry.pit.x - pond.x);
  const dry = (x: number, z: number): boolean => quarry.waterAt(x, z) === 0 && quarry.inPit(x, z) && !inPlantsWay(was.pit, x, z, 0.5);
  const centre = findSpot(60, (p) => dry(p.x, p.z), () => rim(dirToCentre + (random() - 0.5) * 1.4));
  if (centre) {
    const around = (near: number, far: number) => (): XZ => {
      const a = random() * TAU;
      const d = near + random() * (far - near);
      return { x: centre.x + Math.cos(a) * d, z: centre.z + Math.sin(a) * d };
    };
    const placed: ClearSpot[] = [];
    const deal = (count: number, radius: number, near: number, far: number): ClearSpot[] => {
      const got = scatterClear(count, { pick: around(near, far), radius: () => radius, ok: dry, existing: placed });
      placed.push(...got);
      return got;
    };
    makers.debris();
    const turned = (s: ClearSpot): ClearSpot & { yaw: number } => ({ ...s, yaw: random() * TAU });
    const pallets = deal(1, 0.75, 1.5, 3).map(turned);
    const stacks = deal(1, 0.4, 1, 3).map((st) => {
      const n = 3 + Math.floor(random() * 2);
      return { ...st, n, tyres: Array.from({ length: n }, () => ({ jx: (random() - 0.5) * 0.05, jz: (random() - 0.5) * 0.05, yaw: random() * TAU })) };
    });
    const drums = deal(5, DRUM.radius + 0.04, 0.8, 4).map(turned);
    const sideDrums = deal(2, 0.5, 1.5, 4.5).map(turned);
    const tyres = deal(3, TYRE.radius + 0.04, 1, 4).map((t) => ({ ...t, tilt: (random() - 0.5) * 0.08, yaw: random() * TAU }));
    const rolledDrums = deal(1, 0.5, 6, 9).map(turned);
    const rolledTyres = deal(1, TYRE.radius + 0.04, 5, 8).map(turned);
    debris = { pallets, stacks, drums, sideDrums, tyres, rolledDrums, rolledTyres };
  }

  // Dead trees at the rim: where each stands, then how it leans, how tall and its turn.
  const spots: XZ[] = [];
  for (let tries = 0; spots.length < 3 && tries < 200; tries++) {
    const a = random() * TAU;
    const p = quarry.frameAt(a, quarry.rimAt(a) + 4 + random() * 8);
    if (quarry.plantOk(p.x, p.z, 3) && !spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 14)) spots.push(p);
  }
  const deadTrees = spots.map((p) => {
    const lean = (random() - 0.5) * 0.35;
    const h = 4 + random() * 2.5;
    return { ...p, lean, h, yaw: random() * TAU };
  });
  return clearClimb({ posts, spans, signs, container, plant, cabin, excavator, debris, deadTrees }, quarry, groundY);
}

/** What the cabin covers, its door side's clutter and steps with it. */
const cabinFootprint = (at: XZ, turn: number): Footprint => ({ ...framePoint(at, turn, 0, 0.6), hx: CABIN.length / 2 + 0.05, hz: CABIN.width / 2 + 0.65, turn });
/** m: how far a heap may fall under a drum or a tyre that is left standing on it. */
const LEVEL = 0.03;
const LYING = Math.hypot(DRUM.height / 2, DRUM.radius); // m: as far as a drum on its side reaches, however it is turned

/**
 * The deal with whatever is in the climb's way stepped clear of it (`quarry.inClimbsWay`), and, where the plant or a heap was moved off it, whatever is in
 * theirs. Everything else stands where it was dealt, and no numbers are drawn.
 */
function clearClimb(deal: PitSiteDeal, quarry: Quarry, groundY: (x: number, z: number) => number): PitSiteDeal {
  const { pit } = quarry;
  const moved = quarry.was.pit !== pit;
  const [first] = pit.heaps;
  const plant = moved ? plantSite(quarry, groundY) : deal.plant;
  const plantCovers = pit.plant && first ? plantFootprints(pit.plant, first) : [];
  const taken: Footprint[] = [...plantCovers, ...pit.heaps];
  const blocked = (f: Footprint, room = 0): boolean => quarry.inClimbsWay([f], room) || (room || moved ? taken.some((t) => meets(f, t, room)) : false);
  const floor = (x: number, z: number, road = 3): boolean => {
    const p = quarry.polar(x, z);
    return p.s < quarry.floorEdge(p.a) - 1.5 && quarry.waterAt(x, z) === 0 && quarry.roadNear(x, z).d > quarry.roadHalf + road;
  };
  const corners = (f: Extract<Footprint, { turn: number }>): XZ[] => [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([u = 0, v = 0]) => framePoint(f, f.turn, u * f.hx, v * f.hz));

  // The excavator goes with its plant, or stands by itself.
  let excavator = deal.excavator;
  if (plant?.dig) excavator = { at: { x: plant.dig.x, z: plant.dig.z }, turn: plant.dig.turn };
  else {
    const { at, turn } = excavator;
    if (blocked(excavatorFootprint(at, turn))) {
      const to = stepClear(at, (p) => {
        const f = excavatorFootprint(p, turn);
        return !blocked(f, KEPT.room) && 'turn' in f && corners(f).every((c) => floor(c.x, c.z));
      });
      if (to) excavator = { at: to, turn };
    }
    taken.push(excavatorFootprint(excavator.at, excavator.turn));
  }

  // The cabin: where it stood by its plant, at either of the places it is dealt, or stepped along from there.
  let cabin = deal.cabin;
  if (cabin && plant) {
    const fits = (at: XZ, turn: number): boolean => {
      const f = cabinFootprint(at, turn);
      return !quarry.inClimbsWay([f], KEPT.room) && 'turn' in f && corners(f).every((c) => floor(c.x, c.z)) && taken.slice(1).every((t) => !meets(f, t, KEPT.room));
    };
    const stood = cabinFootprint(cabin.at, cabin.turn);
    if (pit.plant !== quarry.was.pit.plant || quarry.inClimbsWay([stood]) || (moved && pit.heaps.some((h) => meets(stood, h)))) { // its plant gone from it, or in the way itself
      const spots = cabinSpots(plant);
      const offPad = (at: XZ, turn: number): boolean => fits(at, turn) && plantCovers.every((t) => !meets(cabinFootprint(at, turn), t, KEPT.room));
      const stepped = spots.slice(1).map(({ at, turn }) => ({ at: stepClear(at, (p) => offPad(p, turn), 20), turn })).flatMap(({ at, turn }) => (at ? [{ at, turn }] : []));
      cabin = spots.find(({ at, turn }) => fits(at, turn)) ?? stepped[0] ?? cabin;
    }
    taken.push(cabinFootprint(cabin.at, cabin.turn));
  }

  // The drums, the tyres and the pallet, one at a time, each clear of the others.
  const pile = deal.debris;
  let debris = pile;
  if (pile) {
    type Spot = { x: number; z: number; r: number };
    const all: Spot[] = Object.values(pile).flat();
    const stones = quarryPlants(quarry);
    const stone = ([x = NaN, z = NaN, size = NaN]: number[]): Footprint => ({ x, z, r: size });
    const big = stones.big.map(stone); // nothing moved goes onto a boulder, nor stays where one was stepped to
    const standing = new Map(all.map((s) => [s, s])); // where each has got to
    // The heap's own fall under a piece, from its middle and round its edge: what the downhill side of something stood bolt upright would be off the ground.
    const fallUnder = ({ x, z, r }: Spot): number => {
      const rises = [quarry.heapRise(x, z), ...Array.from({ length: 12 }, (_, i) => quarry.heapRise(x + Math.cos((i / 12) * TAU) * r, z + Math.sin((i / 12) * TAU) * r))];
      return Math.max(...rises) - Math.min(...rises);
    };
    const clearAt = (s: Spot, p: XZ, r: number): boolean => !blocked({ ...p, r }, KEPT.room) && floor(p.x, p.z, 1) && !big.some((b) => meets({ ...p, r }, b, 0.1))
      && all.every((o) => o === s || Math.hypot((standing.get(o) ?? o).x - p.x, (standing.get(o) ?? o).z - p.z) >= (standing.get(o) ?? o).r + r + 0.1);
    // Each piece with how far it reaches where that is more than it was dealt at, in the order they step.
    const reaches: Array<[Spot[], number]> = [
      [pile.pallets, 0.85], [pile.stacks, 0.47], [pile.drums, 0.4], [pile.sideDrums, LYING], [pile.tyres, 0], [pile.rolledDrums, LYING], [pile.rolledTyres, 0],
    ];
    const step = (moves: (s: Spot, r: number) => boolean): void => {
      for (const [list, reach] of reaches) for (const s of list) {
        const at = standing.get(s) ?? s;
        const r = Math.max(s.r, reach);
        if (!moves(at, r)) continue;
        const to = stepClear(at, (p) => clearAt(s, p, r));
        if (to) standing.set(s, { ...at, ...to });
      }
    };
    // The drums and tyres are dealt without knowing of the boulders, so one that lands in a big one steps off it too (#1593), and so does a pallet (#1594).
    step(({ x, z }, r) => blocked({ x, z, r }) || big.some((b) => meets({ x, z, r }, b)));
    // Nor do they know of the heaps, so one dealt onto a heap's side steps down to the floor (#1647), after the rest, so that none of those moves for it.
    step((at) => fallUnder(at) > LEVEL);
    const put = <S extends Spot>(list: S[]): S[] => list.map((s) => {
      const { x, z } = standing.get(s) ?? s;
      return x === s.x && z === s.z ? s : { ...s, x, z };
    });
    debris = {
      pallets: put(pile.pallets), stacks: put(pile.stacks), drums: put(pile.drums), sideDrums: put(pile.sideDrums),
      tyres: put(pile.tyres), rolledDrums: put(pile.rolledDrums), rolledTyres: put(pile.rolledTyres),
    };
  }

  // The dead trees at the rim, which only the climb's way out over the lip can meet.
  const deadTrees = deal.deadTrees.map((t) => ({ ...t }));
  for (const t of deadTrees) {
    const trunk = (p: XZ): Footprint => ({ x: p.x, z: p.z, r: 0.36 });
    if (!quarry.inClimbsWay([trunk(t)])) continue;
    const to = stepClear(t, (p) => !quarry.inClimbsWay([trunk(p)], 1) && quarry.plantOk(p.x, p.z, 3) && deadTrees.every((o) => o === t || Math.hypot(o.x - p.x, o.z - p.z) >= 14));
    if (to) Object.assign(t, to);
  }
  return { ...deal, plant, cabin, excavator, debris, deadTrees };
}

/** Where the cabin may stand by its plant, the better first: on the pad's far side from the generator, its back to the belts, or behind the hopper. */
function cabinSpots(plant: PlantSite): Array<{ at: XZ; turn: number }> {
  const side = plant.dig ? -plant.dig.side : 1;
  return [
    { at: plantPoint(plant, 4.2, side * 2.6), turn: side > 0 ? plant.turn : plant.turn + Math.PI },
    { at: plantPoint(plant, PLANT.padX0 - 2.8, 0), turn: plant.turn + Math.PI / 2 },
  ];
}

/** The draws of the textures the relics are made in, but for rust's (`rustDraws`): bare timber, painted steel, the cabin's cladding, plain galvanising and the plant's hardcore. */
const TEXTURE_DRAWS = { timber: 668, steel: 320, cladding: 176, galvanised: 96, hardcore: 12828 };

/**
 * The makers the placement list hands `pitSiteDeal`: each takes the numbers its piece's materials draw, in their order, and makes nothing, on any farm's
 * pit (tests/pitListDealt.test.js).
 */
export function skippedMakers(random: Random): PitMakers {
  const T = TEXTURE_DRAWS;
  const take = (...steps: Array<number | typeof rustDraws>): void => {
    for (const s of steps) {
      if (typeof s === 'number') skipDraws(random, s);
      else s(random);
    }
  };
  return {
    site: () => take(T.timber, rustDraws, rustDraws, T.timber * 2), // the fence's posts and strainers are the last two
    container: () => {
      take(T.steel * 2, rustDraws, T.timber);
      const side = random() < 0.5 ? 1 : -1; // containerModel.ts `buildContainer`: which side is nearer
      skipDraws(random, PIT_DRAWS.containerDents);
      return side;
    },
    plant: () => take(T.hardcore, rustDraws, rustDraws, T.steel * 3),
    cabin: () => take(T.cladding, T.steel, rustDraws, T.galvanised, T.timber),
    excavator: () => oldPaintDraws(random, () => 0),
    debris: () => take(PIT_DRAWS.debris),
  };
}

export { EXCAVATOR_BOXES };

/** m: how far a danger sign at the pit's lip reaches from its post, half its board across and a little (quarryDebris.ts `buildSign`, a board 0.9 m wide). */
export const PIT_SIGN_REACH = 0.5;

/** The pit's fence's collider along a span: from post to post, low and thin. */
export const FENCE_SPAN_HALF = 0.07;

/**
 * Everything buildSite stands with a collider, from its deal (#1229): each span of the fence that has its wire, the container, the plant's pad and the
 * second conveyor's trestles off it, the long conveyor, the cabin, the excavator, the stack of tyres, the drums upright and on their sides and the tyre rolled off, and the
 * dead trees; and with no collider, the loose tyres, the pallet and the cabin's bucket, chair and table.
 */
export function pitSiteThings(deal: PitSiteDeal, owner: string | null): KitThing[] {
  const out: KitThing[] = [];
  const own = owner ? { owner } : {};
  const add = (kind: string, name: string, at: XZ, hx: number, hz: number, turn: number, solid = true, round = false): number =>
    out.push({ kind, name, x: at.x, z: at.z, hx, hz, turn, solid, ...(round ? { round } : {}), ...own });
  const inFrame = (at: XZ, turn: number, kind: string, name: string, boxes: number[][]): void => {
    for (const [bx = NaN, bz = NaN, hx = NaN, hz = NaN] of boxes) add(kind, name, framePoint(at, turn, bx, bz), hx, hz, turn);
  };
  for (const { a, b } of deal.spans) {
    add('fence', "the fence round the pit's lip", { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, Math.hypot(b.x - a.x, b.z - a.z) / 2, FENCE_SPAN_HALF, Math.atan2(-(b.z - a.z), b.x - a.x));
  }
  const c = deal.container;
  inFrame(c.at, c.turn, 'prop', "the pit's container", [[0, 0, CONTAINER_SIZE.length / 2, CONTAINER_SIZE.width / 2]]);
  const p = deal.plant;
  if (p) {
    inFrame(p, p.turn, 'prop', "the Old Pit plant's pad",[[(PLANT.padX0 + PLANT.padX1) / 2, 0, (PLANT.padX1 - PLANT.padX0) / 2, PLANT.padHz]]);
    const off = secondLegs(p.headX).filter((x) => x + 0.2 > PLANT.padX1);
    inFrame(p, p.turn, 'prop', "a trestle of the pit plant's conveyor", off.flatMap((x) => [-1, 1].map((sz) => [x, sz * 0.75, 0.2, 0.22])));
    const belt = conveyorBoxes([PLANT.tailX, PLANT.tailY], [p.headX, p.headY]); // the long conveyor, solid to its head over the heap (#1594), past the pad, which covers the short one
    const out = belt.filter(([x = NaN, , , hx = NaN]) => x + hx > PLANT.padX1);
    const [from, to] = [Math.min(...out.map(([x = NaN, , , hx = NaN]) => x - hx)), Math.max(...out.map(([x = NaN, , , hx = NaN]) => x + hx))];
    inFrame(p, p.turn, 'prop', "the pit plant's long conveyor", [[(from + to) / 2, 0, (to - from) / 2, 0.52]]);
  }
  if (deal.cabin) {
    const { at, turn } = deal.cabin;
    inFrame(at, turn, 'prop', "the pit's site cabin", [[0, 0, CABIN.length / 2 + 0.05, CABIN.width / 2 + 0.05]]);
    for (const [name, k] of Object.entries(CABIN_CLUTTER)) add('prop', `the ${name} left by the pit's site cabin`, framePoint(at, turn, k.x, k.z), k.r, k.r, 0, false, true);
  }
  inFrame(deal.excavator.at, deal.excavator.turn, 'prop', "the pit's excavator", EXCAVATOR_BOXES);
  const d = deal.debris;
  if (d) {
    // (By the Old Pit's pond, so they are told apart from #1003's growth round the pit's pond.)
    for (const s of d.pallets) add('prop', "the pallet by the Old Pit's pond", s, s.r, s.r, 0, false, true);
    for (const s of d.stacks) add('prop', "the stack of tyres by the Old Pit's pond", s, 0.33, 0.33, 0);
    for (const s of d.drums) add('prop', "a drum by the Old Pit's pond", s, 0.28, 0.28, 0);
    for (const s of [...d.sideDrums, ...d.rolledDrums]) add('prop', "a drum on its side by the Old Pit's pond", s, DRUM.height / 2, DRUM.radius, s.yaw);
    for (const s of d.tyres) add('prop', "a tyre by the Old Pit's pond", s, TYRE.radius, TYRE.radius, 0, false, true);
    for (const s of d.rolledTyres) add('prop', "a tyre rolled off by the Old Pit's pond", s, TYRE.radius, TYRE.width / 2, s.yaw + Math.PI / 2);
  }
  for (const t of deal.deadTrees) add('tree', 'a dead tree at the pit\'s rim', t, 0.25, 0.25, 0);
  for (const s of deal.signs) add('post', "a danger sign at the pit's lip", s, PIT_SIGN_REACH, PIT_SIGN_REACH, 0, false, true);
  return out;
}

/**
 * How many numbers quarryProps.ts `buildPitGrowth` draws from the relics' growth stream (`pitRelicGrowth`) before the weeds through the excavator's
 * tracks: the verge's plants and the grass, reeds, rushes, sedge and birch it draws in tiles. tests/pitHillWoodPlaces.test.js counts them.
 */
export const RELIC_GROWTH_DRAWS = 1159;

/** m: how far a weed or tuft grown round a relic reaches, for each unit of its size; a bramble or a birch further. */
const GROWN_REACH: Record<string, number> = { grass: 0.2, dock: 0.25, nettle: 0.2, tussock: 0.2, thistle: 0.2, bramble: 0.7 };

/** What of the pit the relics' growth reads (quarry.ts). */
type GrowthPit = Pick<Quarry, 'inPit' | 'waterAt' | 'roadNear' | 'roadHalf'> & Parameters<typeof scrubOk>[0];

/**
 * What has grown round the relics buildSite stood (#1003, #1004; quarryProps.ts `buildPitGrowth` and `buildFieldCover`), none of it solid: the weeds
 * through the excavator's tracks and between the drums, the container's hardstanding with the weeds in its cracks, its lumps and the birch through its
 * sleepers, and the scrub thick round the container, the dead trees' feet and the pallet.
 */
export function relicGrowthThings(deal: PitSiteDeal, quarry: GrowthPit, owner: string | null): KitThing[] {
  const out: KitThing[] = [];
  const own = owner ? { owner } : {};
  const grown = (name: string, at: XZ, r: number): number => out.push({ kind: 'plant', name, x: at.x, z: at.z, hx: r, hz: r, turn: 0, solid: false, round: true, ...own });
  const reach = (kind: string): number => GROWN_REACH[kind] ?? NaN;
  const grow = skipDraws(streamFor('pitRelicGrowth'), RELIC_GROWTH_DRAWS);
  const { at, turn } = deal.excavator;
  for (const w of excavatorGrowth(grow)) grown("a weed through the excavator's tracks", framePoint(at, turn, w.x, w.z), reach(w.kind) * w.s);
  const drums = deal.debris ? [...deal.debris.drums.map((d) => ({ x: d.x, z: d.z, r: DRUM.radius })), ...deal.debris.sideDrums.map((d) => ({ x: d.x, z: d.z, r: 0.45 }))] : [];
  for (const w of drumWeeds(drums, grow)) grown("a weed between the pit's drums", w, reach(w.kind) * w.s);
  const c = deal.container;
  const d = containerDressing(grow, c.side);
  const { x0, x1, halfW } = HARDSTANDING;
  out.push({ kind: 'prop', name: "the container's hardstanding", ...framePoint(c.at, c.turn, (x0 + x1) / 2, 0), hx: (x1 - x0) / 2, hz: halfW, turn: c.turn, solid: false, ...own });
  for (const w of d.weeds) grown("a weed in the container's hardstanding", framePoint(c.at, c.turn, w.x, w.z), reach(w.kind) * w.s);
  for (const l of d.lumps) out.push({ kind: 'prop', name: "a lump off the container's hardstanding", ...framePoint(c.at, c.turn, l.x, l.z), hx: l.size / 2, hz: l.size / 2, turn: 0, solid: false, round: true, ...own });
  grown('the birch through the container\'s sleepers', framePoint(c.at, c.turn, d.sapling.x, d.sapling.z), 0.25 * d.sapling.h);
  // The scrub round the relics, where it may take (quarryProps.ts `buildFieldCover`).
  const clearOfDrums = (x: number, z: number): boolean => drums.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 0.15);
  const ok = (x: number, z: number): boolean => (quarry.inPit(x, z) ? quarry.waterAt(x, z) === 0 && quarry.roadNear(x, z).d > quarry.roadHalf + 0.6 && clearOfDrums(x, z) : scrubOk(quarry, x, z, 0.5));
  const pallet = deal.debris?.pallets[0];
  for (const p of relicScrub({ container: c, trees: deal.deadTrees, pallet: pallet ? { x: pallet.x, z: pallet.z, r: 0.75 } : null }, ok)) {
    grown(`a ${p.kind ?? ''} round the pit's relics`, p, reach(p.kind ?? '') * (p.s ?? NaN));
  }
  return out;
}

/** Everything buildSite stands and what has grown round it, for the placement list: the pit's stream replayed from its start, the makings' draws skipped. */
export function pitRelicThings(quarry: Quarry, heights: { heightAt(x: number, z: number): number }, owner: string | null): KitThing[] {
  const random = streamFor('buildQuarry');
  takeOldPlantDraws(quarry, random);
  const deal = pitSiteDeal(quarry, (x, z) => heights.heightAt(x, z), random, skippedMakers(random));
  return [...pitSiteThings(deal, owner), ...relicGrowthThings(deal, quarry, owner)];
}
