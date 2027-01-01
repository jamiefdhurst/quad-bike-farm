// Where the pit's screening plant goes (pure: no Three.js, so a test can deal a pit and try it). A plant is a line on a flat pad: the feed hopper at
// one end and a conveyor that climbs to end over a heap on the floor. The floor is crowded, so the plant is dealt with the pit (`dealPlant`, called
// by dealPit before the other heaps, which then keep clear of it) and the heap it ends over is the first of them. In the plant's own frame +x runs
// from the hopper to the heap, +z is to its right and y = 0 is the pad's top; screeningPlantModel.ts builds it there and quarryProps.ts stands it
// on the ground, at the height `plantSite` finds.

import { KEPT, inStrip, stepClear, type Footprint } from './pitWay.ts';

type XZ = { x: number; z: number };

/** A heap of graded stone on the pit's floor. */
export interface Heap { x: number; z: number; r: number; h: number; kind: string }
/** Where the screening plant stands: its hopper's end, its heading, its conveyor's climb and the side the excavator works from (0 for neither). */
export interface PlantSpot { x: number; z: number; turn: number; slope: number; side: number }
/** The pit's pond: an ellipse, how deep it is cut and how deep the water stands. */
export interface PitPond { x: number; z: number; rx: number; rz: number; depth: number; water: number }
/** The haul road's two ways down the wall (see quarry.ts `dealPit`). */
export interface PitRoad { dir: number; from: number; sweep: number; halfWidth: number; bend: number }
/** A pit as dealt for one farm (quarry.ts `dealPit`). */
export interface Pit {
  x: number;
  z: number;
  rx: number;
  rz: number;
  yaw: number;
  depth: number;
  bumps: number[][];
  gentleRun: number;
  climbRun: number;
  climbWidth: number;
  buttresses: Array<{ at: number; w: number; run: number }>;
  road: PitRoad;
  pond: PitPond;
  heaps: Heap[];
  plant: PlantSpot | null;
  climbAt: number;
  /** The plant and the heaps as first dealt, where one was in the climb's way and was moved: what the deals after it still draw their numbers against. */
  was?: { plant: PlantSpot | null; heaps: Heap[] };
}
/** The pit's own working that the plant is dealt against (see `dealPlant`). */
export interface PlantContext { at(a: number, s: number): XZ; floorEdge(a: number): number; roadEnds: XZ[]; climbFoot: XZ; roadPaths: XZ[][] }
/** The plant as it stands on the ground (`plantSite`). */
export interface PlantSite { x: number; z: number; turn: number; heap: Heap; padTop: number; headX: number; headY: number; slope: number; dig: (XZ & { turn: number; side: number }) | null }

/** The plant's fixed sizes, shared by the model and the siting (metres, in the plant's frame). */
export const PLANT = {
  padX0: -3.2, // the pad's far end behind the hopper
  padX1: 9.2, // and its near end under the screen
  padHz: 3.4, // half its width
  padRise: 0.06, // its top stands this far over the highest ground it covers
  tailY: 0.85, // the second conveyor's tail, under the screen's discharge, its belt's top
  tailX: 8.9,
  headLift: 0.9, // the second conveyor's head hangs this far over the heap's top
  slopes: [19, 22, 25], // degrees the second conveyor may climb at, the gentlest tried first
  digZ: 8.4, // the excavator's middle, out to one side of the hopper, its bucket (5 to 6.3 m from its middle) on the pad by the hopper
};


// The excavator's tracks and body, as (across, outwards from its middle) points: it runs 2.5 m behind its middle and 6.4 m in front, 3.4 m across.
export type PlantParams = typeof PLANT;

const DIG_FOOTPRINT = [[0, 0], [-1.8, 2.5], [1.8, 2.5], [-1.8, -3.5], [1.8, -3.5], [-1.8, -6], [1.8, -6]];
const rad = (deg: number): number => (deg * Math.PI) / 180;
const segmentDistance = (px: number, pz: number, ax: number, az: number, bx: number, bz: number): number => {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
};

/** The x of each trestle under the second conveyor, in the plant's frame, for a conveyor whose head hangs at `headX`: every 3.6 m from 10.7 m, none near its head. */
export function secondLegs(headX: number): number[] {
  const legs: number[] = [];
  for (let x = 10.7; x < headX - 3.8; x += 3.6) legs.push(x);
  return legs;
}

/** The first conveyor's tail under the crusher and its head over the screen, [x, y] in the plant's frame: the top of its belt. */
export const FIRST_CONVEYOR = { tail: [0.3, 0.75], head: [5.4, 2.55] };

/** m: a conveyor's frame as you and a quad meet it, off the top of its belt: how far under it the return run and its rollers reach, its sides' tops and half its width, and how long each box along it is. */
const CONVEYOR_SOLID = { under: 0.48, over: 0.08, half: 0.52, step: 0.55 };

/**
 * A conveyor's colliders (#1594), `[x, y, z, half x, half y, half z]` in the plant's frame: a run of boxes stepped along it from its tail at `a` up to its
 * head at `b`, each no deeper than the frame is there, so you walk under it where it is over your head and are stopped by it where it isn't, on the heap it
 * ends over as well. The model and the placement list both take them from here.
 */
export function conveyorBoxes(a: readonly number[], b: readonly number[]): number[][] {
  const C = CONVEYOR_SOLID;
  const slope = (b[1] - a[1]) / (b[0] - a[0]);
  const from = a[0] - 0.2;
  const n = Math.ceil((b[0] - from) / C.step);
  const long = (b[0] - from) / n;
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const x0 = from + i * long;
    const low = a[1] + slope * (x0 - a[0]) - C.under;
    const high = a[1] + slope * (x0 + long - a[0]) + C.over;
    out.push([x0 + long / 2, (low + high) / 2, 0, long / 2, (high - low) / 2, C.half]);
  }
  return out;
}

/**
 * Where the plant's legs and posts stand on their footings (#1003), in its frame, for the weeds that grow round them: the hopper's four legs, the tail
 * posts and trestles of the first conveyor, the screen's posts, the second conveyor's trestles and the generator skid's corners (on the side
 * `side`). `[{ x, z, onPad }]`, `onPad` for a footing on the pad rather than the floor.
 */
export function plantFootings(headX: number, side = -1, params: PlantParams = PLANT): Array<XZ & { onPad: boolean }> {
  const out: Array<XZ & { onPad: boolean }> = [];
  const add = (x: number, z: number): number => out.push({ x, z, onPad: x > params.padX0 && x < params.padX1 && Math.abs(z) < params.padHz });
  for (const sx of [-1.12, 1.12]) for (const sz of [-1.75, 1.75]) add(sx, sz);
  for (const sz of [-0.58, 0.58]) add(0.3, sz);
  for (const x of [2.7, 4.0, 4.7, 8.1]) for (const sz of [-0.97, 0.97]) add(x, sz);
  for (const x of secondLegs(headX)) for (const sz of [-0.95, 0.95]) add(x, sz);
  for (const dx of [-1.45, 1.45]) for (const dz of [-0.55, 0.55]) add(6.4 + dx, side * 2.45 + dz);
  return out;
}

/** A point of the plant at (lx, lz) in its frame, in the world. `site` is `{ x, z, turn }`. */
export function plantPoint(site: { x: number; z: number; turn: number }, lx: number, lz: number): XZ {
  return { x: site.x + Math.cos(site.turn) * lx + Math.sin(site.turn) * lz, z: site.z - Math.sin(site.turn) * lx + Math.cos(site.turn) * lz };
}

/** How far the second conveyor's head hangs from the hopper, and how high over the pad's top, for a heap of height `h` and a climb of `slope` degrees. */
export function headFor(h: number, slope: number, params: PlantParams = PLANT): { headY: number; headX: number } {
  const headY = h + params.headLift - params.padRise;
  return { headY, headX: params.tailX + (headY - params.tailY) / Math.tan(rad(slope)) };
}

/** What the floor allows a plant and its heap, for the deal and for moving one: the heap's own place, and where the plant stands at a heading and a climb. */
function plantRules(pit: Pick<Pit, 'x' | 'z' | 'yaw' | 'road' | 'pond'>, ctx: PlantContext, params: PlantParams): {
  heapOk(p: XZ, heapR: number): boolean;
  /** The hopper's place and the sides the excavator has room on, for a plant ending over `heap`, or null where it doesn't fit. */
  standing(heap: Pick<Heap, 'x' | 'z' | 'r' | 'h'>, turn: number, slope: number): { at: XZ; sides: number[] } | null;
} {
  const roadClear = pit.road.halfWidth + 2.5; // a road's edge and a few metres more
  const roadsClear = (x: number, z: number, d: number): boolean => ctx.roadPaths.every((path) => path.every((pt, i) => i + 1 >= path.length || segmentDistance(x, z, pt.x, pt.z, path[i + 1].x, path[i + 1].z) > d));
  const floorOk = (x: number, z: number, margin: number): boolean => {
    const dx = x - pit.x;
    const dz = z - pit.z;
    const qx = dx * Math.cos(pit.yaw) + dz * Math.sin(pit.yaw);
    const qz = -dx * Math.sin(pit.yaw) + dz * Math.cos(pit.yaw);
    const s = Math.hypot(qx, qz);
    return s < ctx.floorEdge(Math.atan2(qz, qx)) - margin
      && Math.hypot((x - pit.pond.x) / pit.pond.rx, (z - pit.pond.z) / pit.pond.rz) > 1 + 1.5 / Math.min(pit.pond.rx, pit.pond.rz)
      && roadsClear(x, z, roadClear)
      && Math.hypot(x - ctx.climbFoot.x, z - ctx.climbFoot.z) > 5;
  };
  return {
    heapOk: (p, heapR) => floorOk(p.x, p.z, heapR * 0.85)
      // The same rules as any heap: off the pond, the roads and the climb's foot.
      && Math.hypot(p.x - pit.pond.x, p.z - pit.pond.z) >= heapR + Math.max(pit.pond.rx, pit.pond.rz) + 2
      && roadsClear(p.x, p.z, heapR + pit.road.halfWidth + 2)
      && Math.hypot(p.x - ctx.climbFoot.x, p.z - ctx.climbFoot.z) >= heapR + 7.2,
    standing(heap, turn, slope) {
      const { headX } = headFor(heap.h, slope, params);
      if (headX - heap.r < params.padX1 + 1.5) return null; // the heap's foot must not reach the pad
      const site = { x: heap.x - Math.cos(turn) * headX, z: heap.z + Math.sin(turn) * headX, turn };
      const ok = (lx: number, lz: number, margin = 0.5): boolean => {
        const p = plantPoint(site, lx, lz);
        return floorOk(p.x, p.z, margin);
      };
      for (const u of [0, 0.5, 1]) for (const v of [-1, 0, 1]) if (!ok(params.padX0 + u * (params.padX1 - params.padX0), v * params.padHz)) return null;
      for (let lx = params.padX1; lx < headX; lx += 2.5) if (!ok(lx, 0, -3)) return null;
      const room = (side: number): boolean => DIG_FOOTPRINT.every(([ox, oz]) => ok(ox, side * (params.digZ + oz), 1));
      return { at: { x: site.x, z: site.z }, sides: [1, -1].filter(room) };
    },
  };
}

/**
 * Deals the plant with the pit, on the flat floor (the floor is level, so the heap's height is all the climb needs): a heap, and a pad, a conveyor
 * and room for the excavator laid in a line away from it, every part of it on floor off the pond and the road feet. `ctx` is the pit's own
 * working: `{ at(a, s), floorEdge(a), roadEnds, climbFoot, roadPaths }` (`roadPaths` the lower halves of the two roads down the wall). Returns `{ heap, plant }` or null: `plant` is `{ x, z, turn, slope, side }`,
 * `side` which side of the hopper (+1 or -1 along z) the excavator stands (0 for neither), for `plantSite` to turn into a place.
 */
export function dealPlant(pit: Pick<Pit, 'x' | 'z' | 'yaw' | 'road' | 'pond'>, ctx: PlantContext, random: () => number, params: PlantParams = PLANT): { heap: Heap; plant: PlantSpot } | null {
  const r = (lo: number, hi: number): number => lo + random() * (hi - lo);
  const { heapOk, standing } = plantRules(pit, ctx, params);
  // Looking first for a place where the excavator has room too, and for any place at all only when there is none.
  for (let tries = 0; tries < 2400; tries++) {
    const needDig = tries < 1600;
    const heapR = needDig ? r(4.2, 5.8) : r(3.6, 4.6); // a smaller, lower heap when the floor is tight: a shorter conveyor
    const h = needDig ? r(2.2, 3.6) : r(1.8, 2.4);
    const a = r(0, Math.PI * 2);
    const hp = ctx.at(a, random() * ctx.floorEdge(a));
    if (!heapOk(hp, heapR)) continue;
    const start = r(0, Math.PI * 2);
    for (let k = 0; k < 24; k++) {
      const turn = -(start + (k * Math.PI) / 12); // the plant's heading: its +x runs (cos(-turn), sin(-turn)) in the world
      for (const slope of params.slopes) {
        const room = standing({ ...hp, r: heapR, h }, turn, slope);
        if (!room) continue;
        const side = room.sides[0] ?? 0;
        if (needDig && !side) continue;
        return { heap: { x: hp.x, z: hp.z, r: heapR, h, kind: random() < 0.5 ? 'gravel' : 'sand' }, plant: { ...room.at, turn, slope, side } };
      }
    }
  }
  return null;
}

/** The excavator's colliders in its frame (excavatorModel.ts `buildExcavator`), [x, z, hx, hz]: the tracks and deck, the house and cab, and the bucket. */
export const EXCAVATOR_BOXES = [[-0.3, 0, 2.2, 1.31], [-0.9, 0, 1.6, 1.2], [5.50762, 0.35, 0.75, 0.55]];

/** What the excavator covers, from the back of its tracks to its bucket's teeth, its boom between them over your head or not. */
export const excavatorFootprint = (at: XZ, turn: number): Footprint => ({ ...plantPoint({ ...at, turn }, 1.9, 0), hx: 4.4, hz: 1.35, turn });

/** What the plant covers: its pad, its second conveyor out to the head, and the excavator's place beside the hopper if it has one. */
export function plantFootprints(plant: PlantSpot, heap: Pick<Heap, 'x' | 'z'>, params: PlantParams = PLANT): Footprint[] {
  const headX = Math.hypot(heap.x - plant.x, heap.z - plant.z);
  const along = (a: number, b: number, hz: number): Footprint => ({ ...plantPoint(plant, (a + b) / 2, 0), hx: (b - a) / 2, hz, turn: plant.turn });
  const out = [along(params.padX0, params.padX1, params.padHz), along(params.padX1, headX, 0.97)];
  if (plant.side) out.push(excavatorFootprint(plantPoint(plant, 0, plant.side * params.digZ), plant.turn + (plant.side * Math.PI) / 2));
  return out;
}

/**
 * Moves a dealt plant out of the climb's way (`strip`) by as little as will do it: the excavator to the hopper's other side, then the plant turned about
 * its heap, then both stepped along the floor, clear of the `others` and then, where there is no such place, wherever there is one (the others are moved
 * after it), and last with the smaller heap of a tight floor. It draws no numbers. Null if nothing fits.
 */
export function movePlant(pit: Pick<Pit, 'x' | 'z' | 'yaw' | 'road' | 'pond'>, ctx: PlantContext, strip: readonly Footprint[], was: { heap: Heap; plant: PlantSpot }, others: readonly Heap[], params: PlantParams = PLANT): { heap: Heap; plant: PlantSpot } | null {
  const { heapOk, standing } = plantRules(pit, ctx, params);
  const headings = (n: number): number[] => Array.from({ length: n }, (_, i) => was.plant.turn + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI * 2) / n); // the nearest first
  const [fine, coarse] = [headings(180), headings(36)];
  const slopes = [was.plant.slope, ...params.slopes.filter((v) => v !== was.plant.slope)];
  const small = { ...was.heap, r: Math.min(was.heap.r, 4.1), h: Math.min(was.heap.h, 2.1) };
  for (const [size, clearOf] of [[was.heap, others], [was.heap, []], [small, others], [small, []]] as const) {
    let found: PlantSpot | null = null;
    const at = stepClear(was.heap, (p) => {
      const heap = { ...size, ...p };
      const still = p.x === was.heap.x && p.z === was.heap.z;
      if (!still && !heapOk(p, heap.r)) return false;
      if (inStrip(strip, [heap], KEPT.room) || clearOf.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + heap.r + 3)) return false;
      for (const turn of still ? fine : coarse) for (const slope of slopes) {
        const room = standing(heap, turn, slope);
        if (!room) continue;
        for (const side of was.plant.side ? [was.plant.side, -was.plant.side].filter((v) => room.sides.includes(v)) : [0]) {
          const plant = { ...room.at, turn, slope, side };
          if (inStrip(strip, plantFootprints(plant, heap, params), KEPT.room)) continue;
          if (clearOf.some((o) => inPlantsWay({ plant, heaps: [heap] }, o.x, o.z, o.r))) continue;
          found = plant;
          return true;
        }
      }
      return false;
    }, 45);
    if (at && found) return { heap: { ...size, ...at }, plant: found };
  }
  return null;
}

/** 0..1 how much the ground at (x, z) is the plant's level pad: 1 under it, easing to 0 over 2.5 m beyond its edge. `plant` is the pit's, or null. */
export function plantPadWeight(plant: Pick<PlantSpot, 'x' | 'z' | 'turn'> | null | undefined, x: number, z: number, params: PlantParams = PLANT): number {
  if (!plant) return 0;
  const mid = (params.padX0 + params.padX1) / 2;
  const dx = x - plant.x - Math.cos(plant.turn) * mid;
  const dz = z - plant.z + Math.sin(plant.turn) * mid;
  if (dx * dx + dz * dz > 14 * 14) return 0; // most of the map is nowhere near it
  const lx = Math.cos(plant.turn) * (x - plant.x) - Math.sin(plant.turn) * (z - plant.z);
  const lz = Math.sin(plant.turn) * (x - plant.x) + Math.cos(plant.turn) * (z - plant.z);
  const d = Math.max(params.padX0 - lx, lx - params.padX1, Math.abs(lz) - params.padHz, 0);
  const t = Math.min(1, d / 2.5);
  return 1 - t * t * (3 - 2 * t);
}

/** Whether a heap of radius `rad` at (x, z) would stand in the plant's way: on its pad, under its conveyor or where the excavator works. */
export function inPlantsWay(pit: Pick<Pit, 'plant' | 'heaps'>, x: number, z: number, rad: number, params: PlantParams = PLANT): boolean {
  const { plant, heaps } = pit;
  if (!plant) return false;
  const { headX } = headFor(heaps[0].h, plant.slope, params);
  const a = plantPoint(plant, params.padX0, 0);
  const b = plantPoint(plant, headX, 0);
  if (segmentDistance(x, z, a.x, a.z, b.x, b.z) < rad + params.padHz + 2) return true;
  if (!plant.side) return false;
  const dig = plantPoint(plant, 0, plant.side * params.digZ);
  return Math.hypot(x - dig.x, z - dig.z) < rad + 7;
}

/**
 * Where the dealt plant stands on the ground `groundY`: the pad's top just over the highest ground it covers, where the second conveyor's head
 * hangs over the heap (its belt's top, in the plant's frame), and where the excavator stands and which way it faces (`dig`, `{ x, z, turn, side }`, or null
 * where there is no side with room or it would be over a road). Null if the pit has no plant.
 */
export function plantSite(
  quarry: { pit: Pick<Pit, 'plant' | 'heaps'>; waterAt(x: number, z: number): number; roadNear(x: number, z: number): { d: number }; roadHalf: number },
  groundY: (x: number, z: number) => number,
  params: PlantParams = PLANT,
): PlantSite | null {
  const { plant, heaps } = quarry.pit;
  if (!plant) return null;
  const heap = heaps[0];
  let top = -Infinity;
  for (const u of [0, 0.25, 0.5, 0.75, 1]) for (const v of [-1, -0.5, 0, 0.5, 1]) {
    const p = plantPoint(plant, params.padX0 + u * (params.padX1 - params.padX0), v * params.padHz);
    top = Math.max(top, groundY(p.x, p.z));
  }
  const padTop = top + params.padRise;
  const headY = groundY(heap.x, heap.z) + params.headLift - padTop;
  const headX = Math.hypot(heap.x - plant.x, heap.z - plant.z); // fixed when it was dealt; the climb is whatever the real heights make it
  const slope = (Math.atan2(headY - params.tailY, headX - params.tailX) * 180) / Math.PI;
  let dig: PlantSite['dig'] = null;
  if (plant.side) {
    const spot = plantPoint(plant, 0, plant.side * params.digZ);
    const clear = DIG_FOOTPRINT.every(([ox, oz]) => {
      const q = plantPoint(plant, ox, plant.side * (params.digZ + oz));
      return quarry.waterAt(q.x, q.z) === 0 && quarry.roadNear(q.x, q.z).d > quarry.roadHalf + 2;
    });
    if (clear) dig = { ...spot, turn: plant.turn + (plant.side * Math.PI) / 2, side: plant.side };
  }
  return { x: plant.x, z: plant.z, turn: plant.turn, heap, padTop, headX, headY, slope, dig };
}
