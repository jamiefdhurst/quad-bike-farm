// Where the river's and the brook's small things stand (#999), as numbers, so the farm's list of placed things (farmPlacement.js) has the same ones the
// props draw (riverProps.ts): the rushes and sedge at the wet edges, the reeds along the brook past the meadow, the loose stones and the ruts at the
// crossing, the tussocks, thistles, docks and cowpats over Brook Meadow, and the stock fence along the brook to the lane's verge. Pure: no Three.js.
// Everything comes from its own random stream (`streamFor('riverside')`), so it is the same however the other builders draw.

import { streamFor } from './propStreams.ts';
import { pointInPolygon, polygonBounds } from './polygons.ts';
import { roadNetwork, type RoadDef, type RoadNetwork } from './roads.ts';
import { bridgePier } from './brook.ts';
import { grassTrackRuts, rutSeedOf, rutsAt } from './trackRuts.ts';
import type { PatAge } from './kits/nature.ts';
import type { Brook, CrossingPlace } from './brook.ts';

type Pt = number[];
type XZ = { x: number; z: number };
/** A plant or stone by the water. */
export interface RiversidePlant { x: number; z: number; s: number; yaw: number; water: boolean }
/** The stock fence along the brook (`brookFence`). */
export interface BrookFence { points: Pt[]; gaps: Pt[]; lengthAt(x: number): number }
/** What the riverside reads of the layout. */
export interface RiversideLayout {
  hill?: {
    river?: { bridge?: { x: number } | null; banks?: { landing: number } | null; worn?: ReadonlyArray<readonly number[]> } | null;
    riverside?: { maxX: number; gates?: number[] | null; points: Pt[]; willows?: number[][] | null; crackWillow?: Pt | null } | null;
  } | null;
  publicLane?: { x: number; halfWidth: number } | null;
  boundaries?: ReadonlyArray<{ points: ReadonlyArray<readonly number[]> }>;
  gateways?: ReadonlyArray<{ boundary: number; at: number; half?: number }>;
  reserved: { crossings: Array<{ at: number[] }> };
  roads?: RoadDef[] | null;
}
/** A wheel line through a crossing, from z `from` to `to`: straight at `x`, or down `path`, its [x, z] every quarter metre, where the track it carries on wanders. */
export interface CrossRut { x: number; from: number; to: number; width: number; path?: ReadonlyArray<readonly [number, number]> }
/** Everything small by the river and the brook (`riversidePlaces`). */
export interface RiversidePlaces {
  rushes: RiversidePlant[];
  sedge: RiversidePlant[];
  /** The brook's own past the village, from their own stream (`brookBanks`, #1535). */
  bankRushes: RiversidePlant[];
  bankSedge: RiversidePlant[];
  brookReeds: Array<RiversidePlant & { kind: string }>;
  stones: RiversidePlant[];
  /** The cobbles and the grass on the gravel bars, from their own stream (`barPlaces`, #1678). */
  barStones: RiversidePlant[];
  barTufts: RiversidePlant[];
  ruts: CrossRut[];
  /** The boundary track's ford over the east brook (#1723), from a stream of its own, its ruts on the track's own wheel lines. */
  fordStones: RiversidePlant[];
  fordRuts: CrossRut[];
  tussocks: RiversidePlant[];
  thistles: RiversidePlant[];
  docks: RiversidePlant[];
  dung: Array<RiversidePlant & { age: PatAge }>;
  fence: BrookFence | null;
}
/** A foam strip's cross-section over a riffle. */
export interface FoamSection { x: number; z: number; hn: number; hs: number; y: number; a: number }

/** How many of each the meadow has (Brook Meadow is about 7 ha), and the stock fence's sizes. */
export const RIVERSIDE_COUNTS: Record<'tussocks' | 'thistles' | 'docks' | 'dung', number> = { tussocks: 700, thistles: 230, docks: 160, dung: 170 };
export const BROOK_FENCE = { off: 1.5, wander: 2.2, gap: 5, gapAt: 0.45, post: 0.1 }; // m off the water's edge, how far a straight stretch may stray from that, the gap's width and where along it is, from its end posts' middles to their faces, with a centimetre over

/** Metres from the line to the water's edge at x on `side` (-1 north, 1 south): where the bank comes out of the water, a bar's shelf or a wall. */
export function waterEdge(brook: Pick<Brook, 'zAt' | 'halfAt' | 'waterAt'>, x: number, side: number): number {
  const z0 = brook.zAt(x);
  for (let r = 0; r < brook.halfAt(x) + 3; r += 0.1) if (brook.waterAt(x, z0 + side * r) < 0.05) return r;
  return brook.halfAt(x) + 3;
}

/** How the river's water is shaded at x (#1000), a multiplier on its colour: darker over a deep pool, paler over a riffle with its gravel showing; 1 elsewhere. */
export function waterShade(brook: Pick<Brook, 'steps' | 'waterDepthAt' | 'riffleK'> | null | undefined, x: number): number {
  if (!brook?.steps) return 1;
  const deep = Math.max(0, Math.min(1, (brook.waterDepthAt(x) - 0.45) / 0.7));
  return (1 - 0.3 * deep) * (1 + 0.45 * brook.riffleK(x));
}

/**
 * The broken water over each riffle (#1000), for a strip of pale flecks laid on the water: per riffle a run of cross-sections { x, z, hn, hs, y, a } every
 * half metre from just above its fall to a little below it, `hn` and `hs` m to its north and south edges (inside the water's edge), `y` a hand over the
 * surface (`heightAt` the ground's), `a` 0..1 how much of it shows, nothing at the run's ends.
 */
export function riffleFoam(brook: Brook | null | undefined, heightAt: (x: number, z: number) => number): FoamSection[][] {
  if (!brook?.steps) return [];
  return brook.riffles().map((r) => {
    const from = r.a - 0.5;
    const to = r.b + 1.5;
    const run: FoamSection[] = [];
    for (let x = from; x <= to + 1e-6; x += 0.5) {
      const z = brook.zAt(x);
      const t = (x - from) / (to - from);
      run.push({ x, z, hn: Math.max(0.2, waterEdge(brook, x, -1) - 0.15), hs: Math.max(0.2, waterEdge(brook, x, 1) - 0.15), y: heightAt(x, z) + brook.waterDepthAt(x) + 0.015, a: Math.sin(Math.PI * t) ** 0.7 * 0.9 });
    }
    return run;
  });
}

/**
 * And over the steep water above the crossing (#1675), where the pasture's stream is let down to the head pool: 1.7 m in 15 m, drawn as smooth as the pool, so
 * from the crossing the river seemed to start at it. One run, every half metre where the surface falls over 4 cm a metre, showing the more the steeper it falls.
 */
export function leadFoam(brook: Brook | null | undefined, heightAt: (x: number, z: number) => number): FoamSection[] {
  const pool = brook?.steps?.from;
  if (!brook || pool === undefined) return [];
  const level = (x: number): number => heightAt(x, brook.zAt(x)) + brook.waterDepthAt(x);
  const run: FoamSection[] = [];
  for (let x = pool + 2; x >= brook.minX + 4; x -= 0.5) { // up from the pool, as far as it goes on falling
    const fall = (level(x - 0.75) - level(x + 0.75)) / 1.5;
    if (fall < 0.04) {
      if (run.length) break;
      continue;
    }
    const half = (side: number): number => Math.max(0.2, waterEdge(brook, x, side) - 0.15);
    run.unshift({ x, z: brook.zAt(x), hn: half(-1), hs: half(1), y: level(x) + 0.015, a: 0.85 * ease(0.03, 0.12, fall) });
  }
  const [first, last] = [run[0], run.at(-1)];
  if (first && last) first.a = last.a = 0;
  return run;
}

/** 0..1, smooth and the same every time, for ragged edges and bare patches: patches a metre or two across. */
const patchy = (x: number, z: number): number => 0.5 + 0.22 * Math.sin(x * 2.1 + z * 1.3) + 0.16 * Math.sin(x * 4.7 - z * 3.1 + 1.7) + 0.12 * Math.sin(x * 9.3 + z * 7.9 + 0.6);
const ease = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * How much of the crossing's gravel shows at (x, z) (#1677), `side` m in from the strip's nearer side and `end` m in from its nearer end: nothing at the very
 * edge, all of it by `GRAVEL_FADE` m in or a little more, raggedly, and `up` the landing (0 at the water, 1 at the top) worn through to the mud in patches.
 */
export const GRAVEL_FADE = 1;
export function gravelOpacity(x: number, z: number, side: number, end: number, up: number): number {
  const ragged = patchy(x, z) * 0.7;
  const edge = ease(0, 1, (side - ragged * 0.6) / GRAVEL_FADE) * ease(0, 1, (end - ragged) / (GRAVEL_FADE * 1.5));
  return edge * (1 - 0.75 * up * ease(0.5, 0.8, patchy(x * 0.8 + 5, z * 0.8)));
}

/** And of a rut, `across` it (-1 to 1, its two edges) and `end` m in from its nearer end: soft at its sides, biting in over the first metres, grown over in patches near them. */
export function rutOpacity(x: number, z: number, across: number, end: number): number {
  const bite = ease(0.1, 2.6, end - patchy(x, z * 0.7) * 1.1);
  return ease(0, 0.55, 1 - Math.abs(across)) * bite * (1 - 0.6 * ease(0.52, 0.78, patchy(x * 1.3 + 9, z * 0.9)) * (1 - ease(4, 7, end)));
}

/** 0..1 where silt and sand have settled in a bar's hollows (#1678), over its stones: patches a metre or two across. */
export const siltAt = (x: number, z: number): number => ease(0.58, 0.78, patchy(x * 0.62 + 3, z * 0.62));

/** m the ground at (x, z) stands over the river's water, by how deep the channel is cut there: below 0 in it. */
export const overWater = (brook: Pick<Brook, 'depthAt' | 'waterDepthAt' | 'cutAt'>, x: number, z: number): number => brook.depthAt(x) - brook.waterDepthAt(x) - brook.cutAt(x, z);

/**
 * What lies and grows on the gravel bars (#1678), from a stream of its own: cobbles, the biggest at each bar's head, upstream, where the water drops them first, and
 * a few tufts of grass on the highest part. None on the crossing's landings, where the cattle drink or on a track.
 */
function barPlaces(brook: Brook, clear: (x: number, z: number) => boolean): { barStones: RiversidePlant[], barTufts: RiversidePlant[] } {
  const random = streamFor('riverBars');
  const barStones: RiversidePlant[] = [];
  const barTufts: RiversidePlant[] = [];
  const river = brook.river;
  if (!river) return { barStones, barTufts };
  for (const side of [-1, 1]) {
    const onBar = (x: number): boolean => brook.barAt(x, brook.zAt(x) + side * brook.halfAt(x) * 0.9) > 0.5;
    for (let x = river.fromX + 4; x < river.toX + river.rampOut; x += 0.5) {
      if (!onBar(x) || onBar(x - 0.5)) continue;
      let to = x;
      while (onBar(to + 0.5)) to += 0.5;
      const length = to - x;
      const spot = (along: number, out: number): XZ => {
        const px = x + along * length;
        return { x: px, z: brook.zAt(px) + side * (waterEdge(brook, px, side) + out) };
      };
      for (let i = 0; i < 5 + length * 0.7; i++) {
        const along = random() ** 1.7;
        const at = spot(along, random() * 2.8 - 0.7);
        const size = 0.05 + random() ** 2 * 0.08 + (1 - along) ** 3 * random() * 0.1;
        const yaw = random() * Math.PI * 2;
        const steep = overWater(brook, at.x, at.z - side * 0.6) < -0.2; // on the lip of a pool, where it would seem to float
        if (clear(at.x, at.z) && brook.barAt(at.x, at.z) > 0.4 && !steep) barStones.push({ ...at, s: size, yaw, water: overWater(brook, at.x, at.z) < 0.06 });
      }
      for (let i = 0; i < 2 + length * 0.25; i++) {
        const at = spot(0.15 + random() * 0.8, 1.8 + random() * 2.2);
        const [s, yaw] = [0.5 + random() * 0.45, random() * Math.PI * 2];
        if (clear(at.x, at.z) && overWater(brook, at.x, at.z) > 0.12 && brook.barAt(at.x, at.z) > 0.15) barTufts.push({ ...at, s, yaw, water: false });
      }
    }
  }
  return { barStones, barTufts };
}

/** m: half the square section of a river gate's post (riverProps.ts builds them 26 cm). */
export const RIVER_GATE_POST = 0.13;

/**
 * Where a post of the fence stands against the north post of the river gate at `x`, on its `side` (-1 west, 1 east): the gate fills its boundary's own gap there
 * (`hurdles`, river.ts), or spans the river where the plan has none.
 */
function byGatePost(layout: RiversideLayout, brook: Brook, x: number, side: number): Pt {
  let z = brook.zAt(x) - brook.halfAt(x) - 1.6;
  for (const g of layout.gateways ?? []) {
    const [a, b] = layout.boundaries?.[g.boundary]?.points ?? [];
    if (!a || !b || a[0] !== x || b[0] !== x || !g.half) continue;
    const mid = (a[1] ?? NaN) + Math.sign((b[1] ?? NaN) - (a[1] ?? NaN)) * g.at;
    if (Math.abs(mid - brook.zAt(x)) < 4) z = mid - g.half;
  }
  return [x + side * (RIVER_GATE_POST + BROOK_FENCE.post + 0.01), z];
}

/**
 * The stock fence along the brook's north bank (#999): from Brook Meadow's river gate to the end of the lane's bridge's wall, `BROOK_FENCE.off` m back from the water, as a
 * few straight stretches (a strainer at each corner, the fencing kit's stock fence, kits/fencing.ts), open where the boundary track crosses the brook and at one gap half-way, so the strip of Low Ley south of the brook can still be reached. `points` [[x, z]], `gaps` [from, to] m along them.
 */
export function brookFence(layout: RiversideLayout, brook: Brook | null | undefined, roads: Pick<RoadNetwork, 'surfaceAt'> = roadNetwork(layout)): BrookFence | null {
  const meadow = layout.hill?.riverside;
  const lane = layout.publicLane;
  if (!meadow?.gates || !brook?.banks || !lane) return null;
  const x0 = meadow.maxX + 0.4;
  const x1 = lane.x - lane.halfWidth - 2;
  const bankAt = (x: number): Pt => [x, brook.zAt(x) - waterEdge(brook, x, -1) - BROOK_FENCE.off - brook.laidBack(x)];
  const samples: Pt[] = [];
  for (let x = x0; x < x1; x += 2) samples.push(bankAt(x));
  samples.push(bankAt(x1));
  // Straight stretches as long as the bank lets them, each within `wander` m of the line it follows and never nearer the water than half of `off`.
  const points = [samples[0]];
  let i = 0;
  while (i < samples.length - 1) {
    let j = i + 1;
    for (let k = i + 2; k < samples.length; k++) {
      const [ax, az] = samples[i];
      const [bx, bz] = samples[k];
      const ok = samples.slice(i + 1, k).every(([sx, sz]) => {
        const z = az + ((bz - az) * (sx - ax)) / (bx - ax);
        return Math.abs(z - sz) < BROOK_FENCE.wander && z < brook.zAt(sx) - waterEdge(brook, sx, -1) - BROOK_FENCE.off * 0.5 - brook.laidBack(sx);
      });
      if (!ok) break;
      j = k;
    }
    points.push(samples[j]);
    i = j;
  }
  // Its first post stands against the first river gate's post, not out in front of its droppers, and it comes up to the post of the one in the farm's east hedge on both sides (#1535).
  points[0] = byGatePost(layout, brook, meadow.gates[1] ?? meadow.maxX, 1);
  const east = meadow.gates[2];
  if (east > x0 && east < x1) {
    const [west, on] = [byGatePost(layout, brook, east, -1), byGatePost(layout, brook, east, 1)];
    points.splice(0, points.length, ...points.filter(([x]) => x < west[0] - 2), west, on, ...points.filter(([x]) => x > on[0] + 2));
  }
  // Its last post stands against the end of the lane's bridge's wall, a finger off the pier's plinth, or stock would walk round it (#1534).
  if (brook.bridge) {
    const pier = bridgePier(lane, brook.zAt(lane.x), -1, -1);
    points[points.length - 1] = [pier.x - pier.base - BROOK_FENCE.post - 0.01, pier.z];
  }
  // Metres along the fence to where it crosses x.
  const lengthAt = (x: number): number => {
    let s = 0;
    for (let k = 0; k + 1 < points.length; k++) {
      const [ax, az] = points[k];
      const [bx, bz] = points[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (x <= bx) return s + (len * (x - ax)) / (bx - ax);
      s += len;
    }
    return s;
  };
  const gaps: Pt[] = [];
  const openAt = (a: number, b: number): number => gaps.push([lengthAt(a), lengthAt(b)]);
  // The roads and tracks it would cross (the boundary track down the farm's east side), with a metre to spare either side.
  let on: number | null = null;
  for (let x = x0; x <= x1; x += 0.25) {
    const z = brook.zAt(x) - waterEdge(brook, x, -1) - BROOK_FENCE.off - brook.laidBack(x);
    const road = roads.surfaceAt(x, z);
    if (road && on === null) on = x;
    if (!road && on !== null) { openAt(on - 1, x + 1); on = null; }
  }
  if (on !== null) openAt(on - 1, x1);
  // The river gate in the farm's own east hedge, between the two posts against its own.
  if (east > x0 && east < x1) openAt(byGatePost(layout, brook, east, -1)[0], byGatePost(layout, brook, east, 1)[0]);
  const mid = x0 + (x1 - x0) * BROOK_FENCE.gapAt;
  openAt(mid - BROOK_FENCE.gap / 2, mid + BROOK_FENCE.gap / 2);
  return { points, gaps: gaps.sort((a, b) => a[0] - b[0]), lengthAt };
}

/** The stretches of the fence between its gaps, as segments [[ax, az], [bx, bz]], for the farm's list of placed things and the tests. */
export function fenceStretches(fence: Pick<BrookFence, 'points' | 'gaps'> | null | undefined): Pt[][] {
  if (!fence) return [];
  const { points, gaps } = fence;
  const lens = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  const at = (s: number): Pt => {
    let left = s;
    for (let i = 0; i < lens.length; i++) {
      if (left <= lens[i] || i === lens.length - 1) {
        const f = Math.min(1, left / lens[i]);
        return [points[i][0] + (points[i + 1][0] - points[i][0]) * f, points[i][1] + (points[i + 1][1] - points[i][1]) * f];
      }
      left -= lens[i];
    }
    return points[points.length - 1];
  };
  const cuts = [0, ...points.slice(1, -1).map((_, i) => lens.slice(0, i + 1).reduce((a, b) => a + b, 0)), total];
  const out: Pt[][] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    let from = cuts[i];
    for (const [g0, g1] of gaps) {
      if (g1 <= from || g0 >= cuts[i + 1]) continue;
      if (g0 > from) out.push([at(from), at(g0)]);
      from = Math.max(from, g1);
    }
    if (cuts[i + 1] > from) out.push([at(from), at(cuts[i + 1])]);
  }
  return out;
}

/**
 * Thin drifts of rushes at the water's edge and sedge up the bank behind them, along the brook's bare mud past the village to its pipe (#1535): 3 to 7 m of
 * them, then 4 to 12 m of bank left as it is, each side in its own time. From a stream of their own, so nothing else by the water moves.
 */
export function brookBanks(brook: Brook, onRoad: (x: number, z: number) => boolean, random: () => number = streamFor('brookBanks')): { rushes: RiversidePlant[]; sedge: RiversidePlant[] } {
  const rushes: RiversidePlant[] = [];
  const sedge: RiversidePlant[] = [];
  const stand = (list: RiversidePlant[], x: number, side: number, out: number, s: number): void => {
    const z = brook.zAt(x) + side * (waterEdge(brook, x, side) + out);
    if (!onRoad(x, z)) list.push({ x, z, s, yaw: random() * Math.PI * 2, water: brook.waterAt(x, z) > 0.05 });
  };
  for (const side of [-1, 1]) {
    for (let x = 680 + random() * 4; x < brook.maxX - 4; ) {
      const to = Math.min(x + 3 + random() * 4, brook.maxX - 4); // short of the headwall
      for (; x < to; x += 0.6 + random() * 0.9) {
        if (random() < 0.7) stand(rushes, x, side, (random() - 0.35) * 0.5, 0.75 + random() * 0.45);
        if (random() < 0.8) stand(sedge, x + random() * 0.5, side, 0.3 + random() * 1.1, 0.65 + random() * 0.5);
      }
      x += 4 + random() * 8;
    }
  }
  return { rushes, sedge };
}

/** m: a willow's trunk collider for each unit of its scale (riverProps.ts), and the big old crack willow's scale beside the farm bridge's place. */
export const WILLOW_TRUNK = 0.3;
export const CRACK_WILLOW_SCALE = 1.9;

/** A way through the water: its middle, `reach` m of level bed to each side, `half` m from the line to the water's edge and `landing` m of worn bank up each side. */
interface Wade { x: number; reach: number; half: number; landing: number }

/**
 * What tyres make of a wade, the river's crossing and the brook's ford (#1723) alike: loose stones and cobbles on the bed and up both landings, thicker at the
 * water's edges where the tyres throw them, `tries` of them less those dealt out, and the ruts, one for each of `lines`, through the water and up each landing.
 * `kept` says which of the stones dealt stay.
 */
function dealWade(
  brook: Brook, { x: middle, reach, half, landing }: Wade, lines: ReadonlyArray<Pick<CrossRut, 'x' | 'width' | 'path'>>,
  { tries, random, plant, kept = () => true }: { tries: number; random: () => number; plant: (x: number, z: number, s: number) => RiversidePlant; kept?: (p: RiversidePlant) => boolean },
): { stones: RiversidePlant[]; ruts: CrossRut[] } {
  const stones: RiversidePlant[] = [];
  for (let i = 0; i < tries; i++) {
    const x = middle + (random() * 2 - 1) * (reach - 0.4);
    const across = (random() * 2 - 1) * (half + landing * 0.7);
    const edgey = Math.abs(Math.abs(across) - half) < 1.2 ? 1 : 0.55;
    if (random() > edgey) continue;
    const z = brook.zAt(x) + across;
    stones.push(plant(x, z, 0.05 + random() ** 2 * 0.16));
  }
  const ruts = lines.map(({ x, width, path }) => ({ x, from: brook.zAt(x) - (brook.halfAt(x) + landing), to: brook.zAt(x) + brook.halfAt(x) + landing, width, ...(path && { path }) }));
  return { stones: stones.filter(kept), ruts };
}

/** How many stones the ford's are dealt from: its tyres have pushed out those dealt in a wheel line, and those beyond its gravel (`gravelWide`) are left out. */
const FORD_STONES = { tries: 108 };

/** How far to each side of the middle a wade's gravel reaches, `up` its landing (0 at the water, 1 at the top): half as wide by the top, where the field takes over. */
export const gravelWide = (wide: number, up: number): number => wide * (1 - Math.min(1, up) * 0.5);

/** The boundary track's ford over the east brook (#1723), on the track's own two wheel lines so they run on through the water. Nothing where the brook has no ford or the track isn't there. */
function fordPlaces(brook: Brook, roads: Pick<RoadNetwork, 'road' | 'pointAt'>, rutSeed: number | null): { stones: RiversidePlant[]; ruts: CrossRut[] } {
  const ford = brook.ford?.();
  const track = roads.road('boundaryTrack');
  if (!ford || !track) return { stones: [], ruts: [] };
  const random = streamFor('brookFord');
  const landing = ford.back ?? 0;
  const near = track.samples.filter((p) => Math.abs(p.x - ford.x) < ford.reach && Math.abs(p.z - ford.z) < ford.half + landing + 3);
  const line = grassTrackRuts(track, rutSeed);
  const lines = ([0, 1] as const).map((k) => {
    const path: Array<[number, number]> = [];
    let width = 0;
    for (let s = near[0]?.s ?? 0; s <= (near.at(-1)?.s ?? -1); s += 0.25) {
      const p = roads.pointAt(track.id, s);
      const wheel = rutsAt(line, s).wheels[k];
      path.push([p.x - p.tz * wheel.off, p.z + p.tx * wheel.off]);
      width += wheel.width;
    }
    const middle = path[Math.floor(path.length / 2)];
    return { x: middle ? middle[0] : ford.x, width: width / Math.max(1, path.length), path };
  });
  const inLine = (p: RiversidePlant): boolean => lines.some(({ path, width }) => path.some(([x, z]) => Math.abs(z - p.z) < 0.4 && Math.abs(x - p.x) < width / 2 + 0.05));
  const kept = (p: RiversidePlant): boolean => {
    const up = Math.max(0, Math.abs(p.z - brook.zAt(p.x)) - ford.half) / Math.max(1, landing * 0.85);
    return !inLine(p) && Math.abs(p.x - ford.x) < gravelWide(ford.reach, up) - 0.15;
  };
  const plant = (x: number, z: number, s: number): RiversidePlant => ({ x, z, s, yaw: random() * Math.PI * 2, water: brook.waterAt(x, z) > 0.05 });
  return dealWade(brook, { x: ford.x, reach: ford.reach, half: ford.half, landing }, lines, { tries: FORD_STONES.tries, random, plant, kept });
}

/** What ages the meadow's cowpats are (#1686), from a stream of their own, so each lies where it did at the size it was: a few fresh, more with a crust on, as many old. */
function ageOfPats(pats: readonly RiversidePlant[]): RiversidePlaces['dung'] {
  const random = streamFor('cowpatAges');
  return pats.map((p) => {
    const k = random();
    return { ...p, age: k < 0.28 ? 'fresh' : k < 0.64 ? 'crusted' : 'old' };
  });
}

/**
 * Everything small the river and the brook have, from the layout and the brook (brook.js), in game metres. Each plant or stone is { x, z, s, yaw, water }
 * (`water` true for one that stands in the water on purpose, as a reed in the shallows does). Null on a farm with no shaped banks (today's).
 */
export function riversidePlaces(
  layout: RiversideLayout,
  brook: Brook | null | undefined,
  { roads = roadNetwork(layout), random = streamFor('riverside') }: { roads?: Pick<RoadNetwork, 'surfaceAt' | 'road' | 'pointAt'>; random?: () => number } = {},
): RiversidePlaces | null {
  const river = layout.hill?.river;
  const meadow = layout.hill?.riverside;
  if (!river || !meadow?.gates || !brook?.banks) return null;
  const crossing = brook.crossing();
  if (!crossing) throw new TypeError('the river has no crossing'); // where reading it threw before
  const cross: CrossingPlace = crossing;
  const wet = (x: number, z: number): boolean => brook.waterAt(x, z) > 0.05;
  const plant = (x: number, z: number, s: number): RiversidePlant => ({ x, z, s, yaw: random() * Math.PI * 2, water: wet(x, z) });
  const nearDrink = (x: number, side: number, r: number): boolean => brook.drinks.some((d) => d.side === side && Math.abs(d.x - x) < r);
  const byCrossing = (x: number, r: number): boolean => Math.abs(x - cross.x) < cross.reach + r;
  const byBridge = (x: number): boolean | null | undefined => river.bridge && Math.abs(x - river.bridge.x) < 10;
  const track = (x: number, z: number): boolean => !!roads.surfaceAt(x, z);
  // A footpath's crossing is kept for its stile or gate (farmPlacement.js `SPOT_RADIUS`, 1.5 m, and a plant's own reach).
  const spots = layout.reserved.crossings;
  const kept = (x: number, z: number): boolean => spots.some((c) => Math.hypot(x - c.at[0], z - c.at[1]) < 2);
  const lane = layout.publicLane;
  const brookEnd = lane ? lane.x - lane.halfWidth - 2.5 : meadow.maxX;

  // Rushes and sedge at the wet edges (#999), both banks of the river and the brook to the lane's verge: soft rush in clumps on the water's edge, sedge
  // just behind it, none on the crossing's landings, at the drinking places or under the farm bridge; thinner on a cut bank, thicker on a bar's edge.
  const rushes: RiversidePlant[] = [];
  const sedge: RiversidePlant[] = [];
  for (const side of [-1, 1]) {
    for (let x = brook.minX + 3; x < brookEnd; x += 0.8 + random() * 2) {
      if (byCrossing(x, 3) || nearDrink(x, side, 5) || byBridge(x)) continue;
      const { out, s } = brook.bendAt(x);
      const cutBank = out === side ? s : 0;
      if (random() < cutBank * 0.6) continue;
      const edge = waterEdge(brook, x, side);
      const zc = brook.zAt(x);
      const zr = zc + side * (edge + (random() - 0.35) * 0.8);
      if (!track(x, zr) && !kept(x, zr)) rushes.push(plant(x, zr, 0.9 + random() * 0.5));
      if (random() < 0.7) {
        // Behind the water's edge where it stands, not where the rush does: on a bend or by a riffle's bar the edge moves a metre in a metre (#1000).
        const back = 0.4 + random() * 1.4;
        const xs = x + (random() - 0.5) * 1.5;
        const zs = brook.zAt(xs) + side * (waterEdge(brook, xs, side) + back);
        if (!track(xs, zs) && !kept(xs, zs)) sedge.push(plant(xs, zs, 0.7 + random() * 0.5));
      }
    }
  }

  // Reeds along the brook past the meadow (the river's own are `river.reeds`, river.js): drifts in its margins and a few up its banks.
  const brookReeds: Array<RiversidePlant & { kind: string }> = [];
  for (let x = meadow.maxX + 2; x < brookEnd; ) {
    const side = random() < 0.5 ? -1 : 1;
    const drift = 2 + random() * 4;
    for (let d = 0; d < drift; d += 0.5 + random() * 0.7) {
      const xx = x + d;
      const z = brook.zAt(xx) + side * (waterEdge(brook, xx, side) + (random() - 0.6) * 0.7);
      if (!track(xx, z)) brookReeds.push({ ...plant(xx, z, 0.65 + random() * 0.45), kind: random() < 0.4 ? 'tall' : 'mid' });
    }
    x += drift + 4 + random() * 10;
  }

  // The crossing's stones, and its two ruts a quad's width apart.
  const reach = river.banks?.landing ?? 7;
  const { stones, ruts } = dealWade(brook, { x: cross.x, reach: cross.reach, half: cross.half, landing: reach }, [-1, 1].map((sgn) => ({ x: cross.x + 0.35 + sgn * 0.55, width: 0.34 })), { tries: 150, random, plant });
  const wade = fordPlaces(brook, roads, rutSeedOf(layout));

  // Brook Meadow's grazing (#999): tussocks in loose groups, thicker towards the water; spear thistles in patches; docks where the ground is trodden
  // and rich, by the drinking places, the gateways and the crossing; cowpats anywhere the cattle graze. None in the water, on the crossing's landings or
  // on a track, and none under the willows' trunks.
  const poly = meadow.points;
  const box = polygonBounds(poly);
  const willows = [...(meadow.willows ?? []).map(([x, side, off]) => [x, brook.zAt(x) + side * (brook.halfAt(x) + off)]), ...(meadow.crackWillow ? [meadow.crackWillow] : [])];
  const clear = (x: number, z: number, keep = 1): boolean => pointInPolygon(poly, x, z, 1)
    && Math.abs(z - brook.zAt(x)) > waterEdge(brook, x, Math.sign(z - brook.zAt(x)) || 1) + keep
    && brook.mudAt(x, z) < 0.3 && !track(x, z) && !willows.some(([wx, wz]) => Math.hypot(x - wx, z - wz) < 1.5);
  const inBox = (): Pt => [box.minX + random() * (box.maxX - box.minX), box.minZ + random() * (box.maxZ - box.minZ)];
  const scatter = (count: number, group: number, spread: number, near: (() => Pt) | null = null, keep = 1): RiversidePlant[] => {
    const out: RiversidePlant[] = [];
    let tries = 0;
    while (out.length < count && tries++ < count * 30) {
      const [cx0, cz0] = near ? near() : inBox();
      for (let k = 0; k < group && out.length < count; k++) {
        const x = cx0 + (random() - 0.5) * spread;
        const z = cz0 + (random() - 0.5) * spread;
        if (clear(x, z, keep)) out.push(plant(x, z, 0.75 + random() * 0.55));
      }
    }
    return out;
  };
  // Tussocks: half in groups by the water (the wet ground the cattle leave), half over the field.
  const byWater = (): Pt => {
    const x = brook.minX + 4 + random() * (meadow.maxX - brook.minX - 8);
    const side = random() < 0.5 ? -1 : 1;
    return [x, brook.zAt(x) + side * (brook.halfAt(x) + 2 + random() * 14)];
  };
  const tussocks = [...scatter(RIVERSIDE_COUNTS.tussocks / 2, 6, 5, byWater, 1.2), ...scatter(RIVERSIDE_COUNTS.tussocks / 2, 4, 8)];
  const thistles = scatter(RIVERSIDE_COUNTS.thistles, 9, 7);
  const rich = [...brook.drinks.map((d) => [d.x, brook.zAt(d.x) + d.side * (brook.halfAt(d.x) + 7)]), ...(river.worn ?? []).map(([x, z]) => [x, z]), [cross.x, cross.z - cross.half - reach - 2], [cross.x, cross.z + cross.half + reach + 2]];
  const docks = scatter(RIVERSIDE_COUNTS.docks, 5, 9, () => rich[Math.floor(random() * rich.length)]);
  const dung = scatter(RIVERSIDE_COUNTS.dung, 1, 0);

  // None on the ford's landings (#1060): left out once they are all placed, so the rest stand where they did.
  const ford = brook.ford?.();
  const offFord = (p: { x: number; z: number }): boolean => !ford || Math.abs(p.x - ford.x) >= ford.reach + 1 || Math.abs(p.z - ford.z) >= ford.half + (ford.back ?? NaN) + 1;
  const banks = brookBanks(brook, track);
  // The gravel bars' (#1678): off the crossing's landings, the cattle's drinking places, the farm bridge and any track or path.
  const bars = barPlaces(brook, (x, z) => !byCrossing(x, 1) && !nearDrink(x, Math.sign(z - brook.zAt(x)) || 1, 4) && !byBridge(x) && !track(x, z) && !kept(x, z));
  return { ...bars, rushes: rushes.filter(offFord), sedge: sedge.filter(offFord), bankRushes: banks.rushes, bankSedge: banks.sedge, brookReeds: brookReeds.filter(offFord), stones, ruts, fordStones: wade.stones, fordRuts: wade.ruts, tussocks, thistles, docks, dung: ageOfPats(dung), fence: brookFence(layout, brook, roads) };
}
