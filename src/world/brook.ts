// The brook (layout.hill.brook): the hill pasture's stream carried on east, out under the pasture's east hedge and across the open country to
// the neighbour's, where it runs past the south of her yard and goes under the public lane, then wanders on past
// the village to the A-road. The land falls east (#565), so the river runs east with it, in bends (`river.bends`), a width that varies
// (`river.vary`), a surface that only ever falls (`useGround`) and drinking places (`river.drinks`), to the lane, which crosses it on the village's
// bridge (`brook.bridge`, laneBridge.ts: no channel is cut in the ground across the tarmac, but the water runs on under the arch at `levelAt`), and on east past the north of the village (#688) to the A-road, where it
// goes into a pipe under the road at its verge (#1534, `BROOK_PIPE`).
// Pure: its line, how deep it is cut, where the water stands and where the culvert is, for the terrain, the water's drawing, the map and
// how wet a quad gets.
//
// Its western reach, just beyond the pasture's hedge, is the river (`layout.hill.river`): the brook widened and deepened (a ramp up from the
// hedge, full for a while, a ramp back down) with a shallow crossing across it. It is the same channel, so it still runs on east to the
// lane's bridge and the A-road, and never meets the edge of the map. Where the boundary track crosses the brook in Low Ley its bed is raised into a ford
// (`b.ford`, #1060) in the same way, with a worn landing cut down each bank.

import type { PlanPoint } from './fieldPlan.ts';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** The ford where the boundary track wades the brook (#1060): its middle, its level bed either side, the ramps, the water over it and its landings. */
export interface BrookFord { x: number; half: number; ramp: number; water: number; landing: number }

/** The brook as the layout has it (`layout.hill.brook`). */
export interface BrookData {
  points: PlanPoint[];
  wander: number;
  halfWidth?: number;
  depth?: number;
  water?: number;
  ford?: BrookFord | null;
  noCulvert?: boolean;
  bridge?: unknown;
}

/** The river's shaped banks (#999). */
export interface RiverBanks {
  freeboard: number;
  from: number;
  full: number;
  wall: number;
  cut: number;
  landing: number;
  drink: number;
  relief: number;
  bar: { from: number, reach: number };
  brook?: { wall?: number, to: number } | null;
}

/** The river's pools and riffles (#1000). */
export interface RiverSteps {
  from: number;
  to: number;
  crossing: number;
  length: number;
  riffles: number[];
  bar: { tail: number, from: number, bend: number, reach: number };
  water: { head: number, foot: number, riffle: number };
  lead: { reach: number, depth: number };
  drop: [number, number] | number[];
  third: number;
  below: number;
  tail: { share: number };
  narrow: number;
}

/** The river, the brook's western reach widened and deepened (`layout.hill.river`). */
export interface RiverData {
  fromX: number;
  toX: number;
  rampIn: number;
  rampOut: number;
  depth: number;
  water: number;
  halfWidth: number;
  crossing?: { x: number, half: number, ramp: number, water: number } | null;
  bends?: { amp: number, k: number, phase: number } | null;
  vary?: { amount: number, k: number, phase: number } | null;
  banks?: RiverBanks | null;
  steps?: RiverSteps | null;
  eastward?: boolean;
  deepFrom?: number;
  level?: number;
  drinks?: Array<readonly [number, number]>;
  worn?: Array<readonly [number, number, number]>;
}

/** What the brook reads of the layout. */
export interface BrookLayout {
  hill?: {
    brook?: BrookData | null,
    river?: RiverData | null,
    pasture: { maxX: number },
    stream: { z: number, wander: number, halfWidth: number, depth: number, water: number },
  } | null;
  publicLane?: { x: number, halfWidth: number } | null;
}

/** A riffle, the crossing's first: from `a` to `b` with its middle `x`, its bar from `barFrom` to `barTo` on `side`. */
export interface Riffle { a: number; b: number; crossing: boolean; x: number; barFrom: number; barTo: number; side: number }

/** A place to cross, the crossing's or the ford's: its middle, its reach, and a point `out` m beyond the water's edge on either bank. */
export interface CrossingPlace {
  x: number;
  z: number;
  half: number;
  reach: number;
  back?: number;
  landing(side: number, out?: number): { x: number, z: number };
}

type At = (x: number, z: number) => number;

/**
 * The lane's bridge over the brook (#1724), in metres. `inner` and `outer` are the wall's two faces out from the edge of the tarmac; `open` half the arch's
 * width and `rise` its height over its springing, which stands `spring` over the water. The land is flat there and the brook ran 0.43 m under it, so it
 * is let down to run `under` m under the road, over the `lead` m above the bridge, falling `fall` a metre beneath it and on until it meets its own fall
 * again. `cut` is where the ground's channel starts and is full, out from the lane's middle past the tarmac's edge: between two of the ground's 1 m lines, under the wall and just outside it.
 */
export const LANE_BRIDGE = { inner: 0.3, outer: 0.8, open: 1.3, rise: 0.85, spring: 0.13, under: 1.32, lead: 20, fall: 0.01, cut: [0.45, 1.35] } as const;

/**
 * Where the brook leaves the farm (#1534), in metres: a pipe `radius` across its half under the A-road, in a headwall at the end of the brook's line. The
 * channel is whole up to a metre short of its end and gone by it, between two of the ground's 1 m lines, and draws in by `narrow` of its width over the
 * last `over` m, so the banks close in on the headwall.
 */
export const BROOK_PIPE = { radius: 0.5, narrow: 0.4, over: 7 } as const;

/** The lane's bridge's walls: `reach` m of parapet either side of the brook, `high` m over the road, bending out `splay` m from `bend` on to a pier `pier` m square; the ring's stones `ring` m deep. */
export const LANE_BRIDGE_WALL = { reach: 5.2, high: 0.93, bend: 4, splay: 0.32, pier: 0.7, ring: 0.27 } as const;

/** The pier the lane's bridge's parapet on side `s` (-1 west) of the lane ends on, at its `e` end (-1 north), the brook's middle at `z0`: its middle, and half of it (`half`) and of the plinth it stands on (`base`). */
export function bridgePier(lane: { x: number, halfWidth: number }, z0: number, s: number, e: number): { x: number, z: number, half: number, base: number } {
  const half = LANE_BRIDGE_WALL.pier / 2 + 0.022;
  return { x: lane.x + s * (lane.halfWidth + (LANE_BRIDGE.inner + LANE_BRIDGE.outer) / 2 + LANE_BRIDGE_WALL.splay), z: z0 + e * (LANE_BRIDGE_WALL.reach + 0.12), half, base: half + 0.05 };
}

/** Where the lane's bridge stands and how its arch is set: its faces `face` m either side of `x`, the arch's middle on the line z = `z` + `slope` (x - `x`), and the arch's heights. */
export interface BridgeSpan { x: number; z: number; slope: number; face: number; inner: number; open: number; spring: number; crown: number }

/** The brook: its line, how deep it is cut, where the water stands and where the culvert is. See `createBrook`. */
export interface Brook {
  minX: number;
  maxX: number;
  bridge: boolean;
  zAt(x: number): number;
  depthAt(x: number): number;
  halfAt(x: number): number;
  waterDepthAt(x: number): number;
  cutAt: At;
  waterAt: At;
  fullness(x: number): number;
  culvert: { x: number, half: number, ease: number } | null;
  mouths: Array<{ x: number, z: number, side: number }>;
  /** The height the water stands at x in game metres, on under the lane's bridge too, where the ground has no channel (once it has its ground). */
  levelAt(x: number): number;
  /** How much further back from the water the bank's top stands at x, where the brook is let down to the bridge. */
  laidBack(x: number): number;
  /** The lane's bridge (null with none, or before it has its ground). */
  span(): BridgeSpan | null;
  line(step?: number): Array<{ x: number, z: number, half: number }>;
  crossing(): CrossingPlace | null;
  ford(): CrossingPlace | null;
  fordK(x: number): number;
  bends(): Array<{ x: number, z: number, out: number }>;
  bendAt(x: number): { out: number, s: number };
  barAt: At;
  reliefAt: At;
  notchAt(x: number, z: number): { k: number, reach: number };
  banks: RiverBanks | null;
  half: number;
  depth: number;
  water: number;
  river: RiverData | null;
  riverK(x: number): number;
  crossK(x: number): number;
  levelK: At;
  mudAt: At;
  deepAt: At;
  drinks: Array<{ x: number, side: number }>;
  riffles(): Array<Riffle & { drop: number | null }>;
  pools(): Array<{ a: number, b: number }>;
  tailMeets(): number | null;
  riffleK(x: number): number;
  steps: RiverSteps | null;
  useGround(fn: (x: number) => number): void;
}

/** A part of the river the brook's sums reach only where it has one: a TypeError naming it, where reading it threw before. */
function need<T>(v: T | null | undefined, what: string): T {
  if (v === null || v === undefined) throw new TypeError(`the brook has no ${what}`);
  return v;
}

/** Null when the layout has no brook (or no hill for it to leave). */
export function createBrook(layout: BrookLayout): Brook | null {
  const found = layout.hill?.brook;
  const hill = layout.hill;
  if (!found || !hill) return null;
  const b: BrookData = found;
  const lane = layout.publicLane;
  // It starts exactly where the pasture's stream is at the hedge, so the two join with no step.
  const startX = hill.pasture.maxX;
  const startZ = hill.stream.z + hill.stream.wander * Math.sin(startX * 0.05 + 1.1);
  const pts: PlanPoint[] = [[startX, startZ], ...b.points];
  const minX = startX;
  const maxX = pts[pts.length - 1][0];
  const half0 = b.halfWidth ?? hill.stream.halfWidth;
  const depth0 = b.depth ?? hill.stream.depth;
  const water0 = b.water ?? hill.stream.water;
  const river = hill.river ?? null;
  const cross = river?.crossing ?? null;
  const ford = b.ford ?? null; // where the boundary track wades the brook (#1060)

  /** 0..1 how much of the river it is at x: widening from `fromX`, full, then narrowing back to the brook by `toX`. */
  const riverK = (x: number): number => (river ? smoothstep(river.fromX, river.fromX + river.rampIn, x) * (1 - smoothstep(river.toX - river.rampOut, river.toX, x)) : 0);
  /** 0..1 how much of the crossing it is at x: the raised bed, with a short ramp down to the deep either side. */
  const crossK = (x: number): number => (cross ? riverK(x) * (1 - smoothstep(cross.half, cross.half + cross.ramp, Math.abs(x - cross.x))) : 0);
  const mix = (a: number, c: number, k: number): number => a + (c - a) * k;
  const bends = river?.bends ?? null;
  const vary = river?.vary ?? null;
  // The banks shaped from the bends (#999, the new farm's `river.banks`): the full river is cut `deepen` m deeper so the water stands `freeboard` m under
  // the field, with a steep wall on the outside of each bend and a gravel bar built up on the inside.
  const banks = river?.banks ?? null;
  const deepen = banks && river ? Math.max(0, banks.freeboard - (river.depth - river.water)) : 0; // banks are the river's, so there is a river whenever there are banks
  const brookBanks = banks?.brook ?? null;

  /** The brook's middle line at x: smooth steps between its waypoints, with a little wander of its own once it is away from the hedge. */
  function zAt(x: number): number {
    const xc = clamp(x, minX, maxX);
    let i = 0;
    while (i < pts.length - 2 && xc > pts[i + 1][0]) i++;
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const t = smoothstep(x0, x1, xc);
    const sway = bends ? bends.amp * Math.sin(xc * bends.k + bends.phase) * riverK(xc) : 0;
    return z0 + (z1 - z0) * t + b.wander * Math.sin(xc * 0.11 + 0.7) * smoothstep(minX, minX + 25, xc) + sway;
  }

  // Where it goes under the lane: no channel across the tarmac and its verges (`culvert.half` either side of the lane's middle), so the road is
  // as level as it was, and the channel deepens back to full over `culvert.ease` m either side.
  // Under the village's bridge (#1724) the channel is cut right up to its walls instead, and the water runs on beneath (`levelAt`).
  const bridge = lane && b.bridge && !b.noCulvert ? lane : null;
  const culvert = bridge ? { x: bridge.x, half: bridge.halfWidth + LANE_BRIDGE.cut[0], ease: LANE_BRIDGE.cut[1] - LANE_BRIDGE.cut[0] }
    : lane && !b.noCulvert ? { x: lane.x, half: lane.halfWidth + 2.2, ease: 4 } : null;

  /** 0..1 how much of its full depth the channel has at x with nothing over it: all of it. */
  const openness = (x: number): number => (x < minX || x > maxX ? 0 : 1);
  /** 0..1 how much of the channel is cut in the ground at x: none across the lane, nor past the pipe's headwall at its end. */
  const across = (x: number): number => (culvert ? smoothstep(0, culvert.ease, Math.abs(x - culvert.x) - culvert.half) : 1) * clamp(maxX - x, 0, 1);
  /** 0..1 how much of its full depth the channel has at x. */
  const fullness = (x: number): number => openness(x) * across(x);
  // What the bed, the water and its surface are worked out from: under the bridge the brook runs on whole, and only the ground's cut (`depthAt`) stops.
  const runs = bridge ? openness : fullness;
  const masked = bridge ? across : (): number => 1;
  // The pools and riffles (#1000, the new farm's `river.steps`). The riffles stand where the layout puts them, the first at the crossing, laid from
  // `cross.x` and nothing else, so where they are (and so the river's width, its bars and how deep its water stands) needs no ground; how far each drops does.
  const steps = river?.steps && cross ? river.steps : null;
  // (`steps` is only there with a crossing, so `cross` is too.)
  const riffleList: Riffle[] = steps && cross
    ? [{ a: cross.x - steps.crossing / 2, b: cross.x + steps.crossing / 2, crossing: true }, ...steps.riffles.map((a) => ({ a, b: a + steps.length, crossing: false }))].map((r, i) => {
        // Its gravel bar: over the riffle and on past its foot, or for the crossing just past its downstream posts, beyond the landings.
        const barFrom = r.crossing ? cross.x + cross.half + 0.5 : r.a - 0.5;
        const barTo = r.crossing ? barFrom + 5 : r.b + steps.bar.tail;
        const mid = (barFrom + barTo) / 2;
        const side = bends ? (Math.sin(mid * bends.k + bends.phase) < 0 ? 1 : -1) : i % 2 ? 1 : -1; // the inside of the bend it is in, never under a cut bank
        return { ...r, x: r.crossing ? cross.x : (r.a + r.b) / 2, barFrom, barTo, side };
      })
    : [];
  // How much of a riffle x is in (0..1), and of its bar (signed by the bar's side), on a quarter-metre grid: halfAt and cutAt ask for them constantly.
  const gridDx = 0.25;
  const gridFrom = steps ? steps.from - 2 : 0;
  const gridN = steps ? Math.ceil((steps.to + 12 - gridFrom) / gridDx) + 1 : 0;
  const riffleGrid = new Float32Array(gridN);
  const barGrid = new Float32Array(gridN);
  for (let i = 0; i < gridN; i++) {
    const x = gridFrom + i * gridDx;
    for (const r of riffleList) {
      // Shallow over the whole of its fall; the bed shelves up onto it from the pool's deep foot over a metre and back down over three quarters.
      riffleGrid[i] = Math.max(riffleGrid[i], clamp(x - (r.a - 1), 0, 1) * clamp((r.b + 0.75 - x) / 0.75, 0, 1));
      const bar = smoothstep(r.barFrom - 1, r.barFrom + 1, x) * (1 - smoothstep(r.barTo - 1, r.barTo + 1, x));
      if (bar > Math.abs(barGrid[i])) barGrid[i] = bar * r.side;
    }
  }
  const onGrid = (g: Float32Array, x: number): number => {
    const f = (x - gridFrom) / gridDx;
    if (!(f > 0 && f < gridN - 1)) return 0;
    const i = Math.floor(f);
    return g[i] + (g[i + 1] - g[i]) * (f - i);
  };
  /** 0..1 how much of a riffle x is in: its shallow, narrower water. */
  const riffleK = (x: number): number => onGrid(riffleGrid, x);
  // The crossing's riffle draws its banks in by `steps.narrow` (its landings are cut down, so it has no bar in the water); the rest are narrowed by their bars.
  // Asked only where there are steps, and so a crossing.
  const crossingRiffleK = (x: number): number => (cross && Math.abs(x - cross.x) < cross.half ? riffleK(x) : 0);
  // The pools, each { a, b } from its head to its foot: the head pool from `steps.from` down to the crossing, then one between each riffle and the next,
  // so every pool ends in a riffle. Either side of the crossing a pool's deep water ends where the crossing's bed ramps up to its shallows, and either
  // side of a riffle where the bed starts to shelve up onto it. Below the last riffle, where the river narrows into the brook, there is no pool: the
  // surface falls `tail.share` as fast as the steady fall until it meets it again, at most at `steps.to`.
  const shallows = cross ? cross.half + cross.ramp : 0;
  const poolList: Array<{ a: number, b: number }> = [];
  if (steps && cross) {
    let a = steps.from;
    for (const r of riffleList) {
      poolList.push({ a, b: r.crossing ? Math.min(r.a, cross.x - shallows) : r.a - 1 });
      a = r.crossing ? Math.max(r.b, cross.x + shallows) : r.b + 0.75;
    }
  }
  // Above the head pool the steady surface is let down `lead.depth` m over `lead.reach` m, where the pasture's stream falls into the river's head, so the
  // head pool starts that much under the field and the bank above the crossing stays 0.3 m clear of it as it climbs.
  const head = steps ? steps.from - steps.lead.reach : 0;
  const stepped = (x: number): boolean => !!steps && x >= head && x <= steps.to;
  /** Metres of water standing in the river's pools and riffles at x: deepening down each pool to its foot, shallow over a riffle. */
  function steppedWater(x: number): number {
    const w = need(steps, 'steps').water; // asked only where `stepped`
    // Up to a riffle's middle the pool above it, held at its foot's depth past its foot, then the next pool, held at its head's: so the water's depth
    // is one smooth run from the deep foot onto the shallows and off again, and the bed has no ledge (the recheck found a 0.45 m one at every foot).
    const k = riffleList.findIndex((r) => x < r.x);
    const p = k < 0 ? null : poolList[k];
    const pool = p ? mix(w.head, w.foot, clamp((x - p.a) / Math.max(1, p.b - p.a), 0, 1)) : need(river, 'river').water; // below the last riffle, the steady water
    return mix(pool, w.riffle, riffleK(x));
  }

  // The river keeps the surface where it was and deepens the bed under it; the crossing raises the bed again until `cross.water` m stand over it.
  // These three are asked only where there is a river.
  const riverDepth = (x: number): number => mix(depth0, need(river, 'river').depth + deepen, riverK(x));
  const steadyWater = (x: number): number => mix(water0, need(river, 'river').water, riverK(x));
  const riverWater = (x: number): number => (stepped(x) ? mix(water0, steppedWater(x), riverK(x)) : steadyWater(x));
  const baseDepth0 = (x: number): number => {
    if (!river) return depth0 * runs(x);
    const d = riverDepth(x);
    return (cross ? mix(d, d - steadyWater(x) + cross.water, crossK(x)) : d) * runs(x);
  };
  const steadyDepth0 = (x: number): number => (river ? (cross ? mix(steadyWater(x), cross.water, crossK(x)) : steadyWater(x)) : water0) * runs(x);
  // The ford (#1060), as the crossing does it: the bed raised under a surface kept where it was until `ford.water` m stand over it, level `ford.half` m
  // either side of its middle and ramping back down to the brook's own bed over `ford.ramp` m. `fordLift` is how far the bed is raised, given the water.
  const fordK = (x: number): number => (ford ? 1 - smoothstep(ford.half, ford.half + ford.ramp, Math.abs(x - ford.x)) : 0);
  const fordLift = (x: number, w: number): number => (ford ? Math.max(0, w - ford.water * runs(x)) * fordK(x) : 0);
  const baseDepthAt = (x: number): number => baseDepth0(x) - fordLift(x, steadyDepth0(x));
  /** The steady river's water at x, as it stood before the pools: what its surface, and so the pools', are worked out from. */
  const steadyDepthAt = (x: number): number => steadyDepth0(x) - fordLift(x, steadyDepth0(x));
  // Where the land rises downstream the water would run uphill (the surface is the ground at its middle less the cut plus the water standing). With
  // the ground along the line (`useGround`, from terrainHeight.ts) on a river that runs east (`river.eastward`, the new farm's) the channel is cut that much deeper there, so its surface only ever falls (#565).
  let ground: ((x: number) => number) | null = null;
  let lower: number[] | null = null;
  const surfaceAt = (x: number): number => need(ground, 'ground')(x) - baseDepthAt(x) + steadyDepthAt(x); // asked only once there is ground
  function lowerAt(x: number): number {
    if (!ground || x <= minX + 1 || x >= maxX) return 0;
    if (!lower) {
      // From a metre past the pasture's hedge: at `minX` the ground still has the stream's own channel in it (hill.js).
      lower = [];
      let low = Infinity;
      for (let xx = minX + 1; xx <= maxX; xx++) {
        const s = surfaceAt(xx);
        low = Math.min(low, s);
        lower.push(s - low);
      }
    }
    const f = x - (minX + 1);
    const i = Math.min(lower.length - 2, Math.floor(f));
    return lower[i] + (lower[i + 1] - lower[i]) * (f - i);
  }
  /** How deep the water stands in the channel at x (before any rise after rain). */
  const waterDepth0 = (x: number): number => (river ? (cross ? mix(riverWater(x), cross.water, crossK(x)) : riverWater(x)) : water0) * runs(x);
  const waterDepthFull = (x: number): number => waterDepth0(x) - fordLift(x, waterDepth0(x));
  const waterDepthAt = (x: number): number => waterDepthFull(x) * masked(x);

  // How much deeper the channel is cut to run under the lane's bridge (#1724), every quarter metre from `lead` m above it to where the brook's own fall has caught up.
  const sinkFrom = bridge ? bridge.x - LANE_BRIDGE.lead : Infinity;
  let sinks: Float32Array | null = null;
  function sinkAt(x: number): number {
    if (!bridge || !ground || x <= sinkFrom || x >= bridge.x + 60) return 0;
    if (!sinks) {
      const low = ground(bridge.x) - LANE_BRIDGE.under;
      const face = bridge.x - bridge.halfWidth - LANE_BRIDGE.outer;
      const own = Float32Array.from({ length: Math.ceil((bridge.x + 60 - sinkFrom) / gridDx) + 2 }, (_, i) => {
        const at = sinkFrom + i * gridDx;
        const over = surfaceAt(at) - lowerAt(at) - (low - (at - bridge.x) * LANE_BRIDGE.fall);
        return Math.max(0, over) * smoothstep(sinkFrom, face, at);
      });
      sinks = own;
    }
    const f = (x - sinkFrom) / gridDx;
    const i = Math.floor(f);
    return sinks[i] + (sinks[i + 1] - sinks[i]) * (f - i);
  }

  // The surface of the pools and riffles (#1000), worked out once from the ground: the steady surface (the ground less the cut plus the water, held from
  // rising) is the line they step about. Each pool's surface falls `third` as fast as it does, so it climbs nearer the field down the pool, and each
  // riffle drops it to `below` m under it again, by `drop[0]` to `drop[1]` m. The water stands on the bed, so the bed is the surface less the water: the
  // cut is worked from the surface, never the surface from the cut, or a deeper cut and deeper water cancel and the river is one steady fall (#565).
  let profile: { F: Float32Array, n: number, meet: number | null, drops: number[] } | null = null;
  function stepProfile(): typeof profile {
    if (profile || !ground || !steps) return profile;
    const n = Math.ceil((steps.to - head) / gridDx) + 1;
    const at = (x: number): number => head + x * gridDx;
    const T = new Float64Array(n); // the steady surface, never rising
    for (let i = 0; i < n; i++) T[i] = Math.min(i ? T[i - 1] : Infinity, surfaceAt(at(i)) - lowerAt(at(i)));
    const Tx = (x: number): number => {
      const f = clamp((x - head) / gridDx, 0, n - 1);
      const i = Math.min(n - 2, Math.floor(f));
      return T[i] + (T[i + 1] - T[i]) * (f - i);
    };
    const [dMin, dMax] = steps.drop;
    const lead = steps.lead.depth;
    let p = steps.from;
    let sp = Tx(p) - lead;
    const marks = riffleList.map((r) => {
      const sa = sp - (Tx(p) - Tx(r.a)) * steps.third;
      const drop = clamp(sa - (Tx(r.b) - steps.below), dMin, dMax);
      p = r.b;
      sp = sa - drop;
      return { sa, drop };
    });
    const last = riffleList[riffleList.length - 1];
    const S = (x: number): number => {
      if (x < steps.from) return Tx(x) - lead * smoothstep(head, steps.from, x);
      let from = steps.from;
      let s0 = Tx(from) - lead;
      for (let i = 0; i < riffleList.length; i++) {
        const r = riffleList[i];
        if (x < r.a) return s0 - (Tx(from) - Tx(x)) * steps.third;
        if (x <= r.b) return marks[i].sa - marks[i].drop * smoothstep(r.a, r.b, x);
        from = r.b;
        s0 = marks[i].sa - marks[i].drop;
      }
      return Math.min(s0 - (Tx(from) - Tx(x)) * steps.tail.share, Tx(x)); // below the last riffle, until it meets the steady fall again
    };
    const F = new Float32Array(n); // the freeboard: how far the surface stands under the ground at the middle
    let meet: number | null = null;
    for (let i = 0; i < n; i++) {
      const x = at(i);
      const s = S(x);
      F[i] = ground(x) - s;
      if (meet === null && x > last.b && s >= Tx(x) - 1e-6) meet = x;
    }
    profile = { F, n, meet, drops: marks.map((m) => m.drop) };
    return profile;
  }
  /** Metres the water's surface stands under the ground at the river's middle at x. */
  function freeboardAt(x: number): number {
    const pr = stepProfile();
    if (!pr || !stepped(x)) return baseDepthAt(x) - steadyDepthAt(x) + lowerAt(x);
    const f = clamp((x - head) / gridDx, 0, pr.n - 1);
    const i = Math.min(pr.n - 2, Math.floor(f));
    return pr.F[i] + (pr.F[i + 1] - pr.F[i]) * (f - i);
  }
  const depthAt = (x: number): number => (stepped(x) ? freeboardAt(x) + waterDepthAt(x) : (baseDepthAt(x) + lowerAt(x) + sinkAt(x)) * masked(x));
  const levelAt = (x: number): number => need(ground, 'ground')(x) - freeboardAt(x) - sinkAt(x);
  const laidBack = (x: number): number => 1.4 * sinkAt(x);
  /** The bank's extra cut where the brook is let down to the bridge: all of it out to the water's edge, so the water is as wide as it was, then laid back at about 1 in 1. */
  function sinkCut(x: number, r: number, half: number): number {
    const sink = sinkAt(x);
    return sink > 0 ? sink * masked(x) * (1 - smoothstep(half + 0.05, half + 1.25 + laidBack(x), r)) : 0;
  }
  function span(): BridgeSpan | null {
    if (!bridge || !ground) return null;
    const face = bridge.halfWidth + LANE_BRIDGE.outer;
    const [a, c] = [zAt(bridge.x - face), zAt(bridge.x + face)];
    const spring = levelAt(bridge.x) + LANE_BRIDGE.spring;
    return { x: bridge.x, z: (a + c) / 2, slope: (c - a) / (2 * face), face, inner: bridge.halfWidth + LANE_BRIDGE.inner, open: LANE_BRIDGE.open, spring, crown: spring + LANE_BRIDGE.rise };
  }
  const halfAt = (x: number): number => (half0 * (0.55 + 0.45 * fullness(x))) * (river ? mix(1, river.halfWidth / half0, riverK(x)) : 1) * (vary ? 1 + vary.amount * Math.sin(x * vary.k + vary.phase) * riverK(x) : 1) * (steps ? 1 - steps.narrow * crossingRiffleK(x) : 1)
    * (1 - BROOK_PIPE.narrow * smoothstep(maxX - BROOK_PIPE.over, maxX - 1, x));

  /** The riffles, the crossing first (`crossing` true): each from `a` to `b` with its middle `x`, its bar's side and reach, and with the ground the m it drops. */
  const riffles = (): Array<Riffle & { drop: number | null }> => {
    const pr = stepProfile();
    return riffleList.map((r, i) => ({ ...r, drop: pr ? pr.drops[i] : null }));
  };
  /** The pools, each { a, b } from its head to its foot, each ending in a riffle: the head pool above the crossing, then one between each pair. */
  const pools = (): Array<{ a: number, b: number }> => poolList.map((p) => ({ ...p }));
  /** Where the surface meets the river's steady fall again below its last riffle (null with no ground, or if it doesn't by `steps.to`). */
  const tailMeets = (): number | null => stepProfile()?.meet ?? null;

  /**
   * The bend at x (#999): `out` the side its outside is on (-1 north, 1 south: the line bulges that way, `sway` is a sine), and `s` 0..1 how much of a
   * bend it is, none in the straight between two bends, on the river's ramps or by the crossing, whose banks are its landings.
   */
  function bendAt(x: number): { out: number, s: number } {
    if (!banks || !bends) return { out: 1, s: 0 };
    const sn = Math.sin(x * bends.k + bends.phase);
    const clear = cross ? smoothstep(cross.half + cross.ramp, cross.half + cross.ramp + 4, Math.abs(x - cross.x)) : 1;
    return { out: sn < 0 ? -1 : 1, s: smoothstep(banks.from, banks.full, Math.abs(sn)) * Math.min(1, riverK(x) / 0.6) * clear }; // a bend on the ramps is full once the river is
  }

  /** Every bend of the river where it is the river (at least half its width): its apex's x and middle, and the side its outside is on. */
  function bends_(): Array<{ x: number, z: number, out: number }> {
    if (!banks || !bends) return [];
    const out: Array<{ x: number, z: number, out: number }> = [];
    for (let n = -20; n <= 20; n++) {
      const x = (Math.PI / 2 + n * Math.PI - bends.phase) / bends.k;
      if (x <= minX || x >= maxX || riverK(x) < 0.5) continue;
      out.push({ x, z: zAt(x), out: bendAt(x).out });
    }
    return out;
  }

  /**
   * 0..1 how much the bank at (x, z) is trodden or cut down to a ramp: the crossing's landings on both banks, and each drinking place on its own side. In it
   * the ground slopes from just above the water at the edge up to the field `reach` m back (`banks.landing`, `banks.drink`).
   */
  function notchAt(x: number, z: number): { k: number, reach: number } {
    if (!banks) return { k: 0, reach: 1 };
    let k = 0;
    let reach = banks.drink;
    if (cross) {
      const across = 1 - smoothstep(cross.half - 0.5, cross.half + 2, Math.abs(x - cross.x));
      if (across > k) { k = across; reach = banks.landing; }
    }
    if (ford) {
      const across = 1 - smoothstep(ford.half - 0.5, ford.half + 1.5, Math.abs(x - ford.x)); // the ford's landings (#1060), both banks
      if (across > k) { k = across; reach = ford.landing; }
    }
    for (const d of drinks) {
      if ((z - zAt(x)) * d.side < 0) continue;
      const kd = 1 - smoothstep(1.5, 4, Math.abs(x - d.x));
      if (kd > k) { k = kd; reach = banks.drink; }
    }
    return { k, reach };
  }

  /** Metres the channel is cut into the ground at (x, z). */
  function cutAt(x: number, z: number): number {
    if (x <= minX || x > maxX) return 0; // at `minX` itself it is still the pasture's stream cut (hill.js), or the two cut there and leave a pit
    const half = halfAt(x);
    const dz = z - zAt(x);
    const r = Math.abs(dz);
    const sunk = sinkCut(x, r, half);
    // The brook's own banks run on past where its rushes stop (`brook.to`) to the bridge's wall, so there is no step in them there (#1724).
    if (!banks || (riverK(x) <= 0 && x > Math.max(brookBanks?.to ?? -Infinity, bridge?.x ?? -Infinity))) {
      if (r > half + 1.2) return sunk;
      return (depthAt(x) - sinkAt(x) * masked(x)) * (1 - smoothstep(half * 0.4, half + 1.2, r)) + sunk;
    }
    if (r > half + Math.max(banks.landing, banks.bar.reach) + 1) return 0;
    const d = depthAt(x) - sinkAt(x) * masked(x);
    const dry = d - waterDepthAt(x); // the cut at which the water's surface stands
    const k = riverK(x);
    // Banks either side: the river's (`banks.wall` m from the bed's edge to the field) and, past the meadow, the brook's own steep little banks.
    // The brook's wall stands a little further out than the river's, so its water is as wide as it was (#999 only steepens the bank above it).
    const wall = mix(brookBanks?.wall ?? 1.6, banks.wall, k);
    const inner = mix(0.45, 0.75, k);
    let cut = d * (1 - smoothstep(half - wall * inner, half + wall * (1 - inner), r));
    const { out, s } = bendAt(x);
    if (s > 0) {
      const u = dz * out; // + towards the bend's outside
      if (u > 0) cut = mix(cut, d * (1 - smoothstep(half - banks.cut, half + 0.2, r)), s); // the cut bank: a steeper wall
      else {
        // The point bar: the bed shelves up from the deep to just under the water at `bar.from` of the half-width, comes out of it as gravel and runs
        // gently on up to the field `bar.reach` m beyond the edge.
        const a = half * 0.3;
        const bFrom = half * banks.bar.from;
        const c = half + banks.bar.reach;
        const shelf = dry + 0.06;
        const bar = r <= a ? d : r <= bFrom ? mix(d, shelf, smoothstep(a, bFrom, r)) : r >= c ? 0 : shelf * (1 - ((r - bFrom) / (c - bFrom)) ** 1.6); // flat by the water, steeper to the field
        cut = mix(cut, bar, s);
      }
    }
    // A riffle's gravel bar (#1000), on the inside of the bend it is in: the bed shelves up out of the shallow water at `bar.from` of the half-width (on a
    // bend, where the bend's own bar already stands out there, further in, to `bar.bend`) and runs on up to the field, so the water is narrower still.
    const rb = steps ? onGrid(barGrid, x) : 0;
    if (steps && rb !== 0 && dz * rb > 0) { // a bar is only there with steps
      const bFrom = half * mix(steps.bar.from, steps.bar.bend, s);
      const a = Math.min(half * 0.15, bFrom * 0.5);
      const c = half + steps.bar.reach;
      const shelf = dry + 0.06;
      const bar = r <= a ? d : r <= bFrom ? mix(d, shelf, smoothstep(a, bFrom, r)) : r >= c ? 0 : shelf * (1 - ((r - bFrom) / (c - bFrom)) ** 1.6);
      cut = mix(cut, bar, Math.abs(rb));
    }
    // The crossing's landings and the drinking places: the bank sloped from just above the water at the edge to the field `reach` m back.
    const notch = notchAt(x, z);
    // The ramp runs on a metre into the water, 0.1 m under it there, and the bed shelves on down from it at 1 in 2, so it is one slope through the edge.
    if (notch.k > 0) {
      const ramp = (dry + 0.1) * clamp(1 - (r - (half - 1)) / (notch.reach + 1), 0, 1);
      const shelf = r < half - 1 ? Math.min(cut, dry + 0.1 + (half - 1 - r) * 0.5) : 0;
      cut = mix(cut, Math.max(ramp, shelf), notch.k);
    }
    // Its first 4 m past the pasture's hedge keep the stream's own gentle profile, so there is no step at the seam where hill.js's cut ends.
    const seam = smoothstep(minX, minX + 4, x);
    if (seam < 1) cut = mix(r > half + 1.2 ? 0 : d * (1 - smoothstep(half * 0.4, half + 1.2, r)), cut, seam);
    return Math.max(0, cut) + sunk;
  }

  /** 0..1 how much of a gravel bar (x, z) is on: the shelf on the inside of a bend, out of the water and up the slope, for the ground's paint. */
  function barAt(x: number, z: number): number {
    const { out, s } = bendAt(x);
    const rb = steps ? onGrid(barGrid, x) : 0;
    if (s <= 0.05 && Math.abs(rb) <= 0.05) return 0;
    const half = halfAt(x);
    const shelf = (u: number, from: number, reach: number): number => (u < -0.5 ? 0 : 1 - smoothstep(half * (1 - from) + reach * 0.5, half * (1 - from) + reach, u));
    // A bend is only there with banks, and a riffle's bar with steps.
    const bend = s > 0.05 && banks ? s * shelf(-(z - zAt(x)) * out - half * banks.bar.from, banks.bar.from, banks.bar.reach) : 0;
    const rf = steps ? mix(steps.bar.from, steps.bar.bend, s) : 0;
    const riffle = Math.abs(rb) > 0.05 && steps ? Math.abs(rb) * shelf((z - zAt(x)) * Math.sign(rb) - half * rf, rf, steps.bar.reach) : 0; // a riffle's (#1000)
    return Math.max(bend, riffle);
  }

  /**
   * Metres of low hummocks on the banks at (x, z) (#999): a few centimetres of rise and hollow from a metre and a half off the water out to a dozen metres,
   * so the field by the river is not a lawn. On the river and on the brook past the meadow (`banks.brook.to` its east end), nowhere else.
   */
  function reliefAt(x: number, z: number): number {
    if (!banks || x <= minX + 2 || x > maxX) return 0;
    const k = Math.max(riverK(x), brookBanks ? 1 - smoothstep(brookBanks.to - 6, brookBanks.to, x) : 0);
    if (k <= 0) return 0;
    const half = halfAt(x);
    const r = Math.abs(z - zAt(x));
    const band = smoothstep(half + 1.2, half + 3, r) * (1 - smoothstep(half + 9, half + 14, r));
    if (band <= 0) return 0;
    const n = 0.55 * Math.sin(x * 0.93 + z * 0.41) + 0.45 * Math.sin(x * 0.37 - z * 1.13 + 1.3) + 0.35 * Math.sin(x * 1.71 + z * 0.77 + 4.2);
    return banks.relief * k * band * (1 - notchAt(x, z).k) * n / 1.35;
  }

  /** 0..1 how much water stands at (x, z): the channel where it is cut deeper than the water stands. */
  function waterAt(x: number, z: number): number {
    const wd = waterDepthAt(x);
    if (wd < 0.03) return 0;
    const dry = depthAt(x) - wd;
    const d = cutAt(x, z) - dry;
    const w = clamp(d / (wd * 0.5), 0, 1);
    // In the river only deep water counts as deep: over the crossing it is a wade (under the engine's gulp threshold), in the deep it drowns. Over the
    // brook's ford (#1060) the same, so its shallows are a wade too.
    const k = Math.max(riverK(x), fordK(x));
    return k > 0 ? w * mix(1, clamp((d - 0.05) / (river?.deepFrom ?? 0.45), 0, 1), k) : w;
  }

  /** 0..1 how much of the river's deep water is at (x, z): only the river's own, and not over the crossing's shallows. */
  function deepAt(x: number, z: number): number {
    const k = riverK(x);
    return k > 0.3 ? clamp((waterAt(x, z) - 0.8) / 0.2, 0, 1) : 0;
  }

  /**
   * 0..1 how much the ground at (x, z) is levelled across the river to the ground at its middle, so a wide river has level banks and the
   * water sits in them (terrainHeight.ts blends the ground at its middle across the valley).
   */
  function levelK(x: number, z: number): number {
    const k = riverK(x);
    if (k <= 0) return 0;
    const rv = need(river, 'river'); // riverK is 0 with no river
    const r = Math.abs(z - zAt(x));
    if (!banks) return k * (1 - smoothstep(halfAt(x) + 1, halfAt(x) + (rv.level ?? 7), r));
    // With shaped banks (#999) only the water's edge is held level, and the land comes back to its own lie over a reach that changes along the river
    // (between 60% and all of `river.level`), so the field beside it rolls instead of lying in a plane.
    const reach = (rv.level ?? 7) * (0.6 + 0.2 * (1 + Math.sin(x * 0.083 + 2.1)));
    return k * (1 - smoothstep(halfAt(x) + 0.3, halfAt(x) + reach, r));
  }

  /** The poached drinking places (`river.drinks`: [x, side], side -1 north and 1 south): where the cattle come down to the water, a trodden patch of mud; and `river.worn` ([x, z, r]) the gateways'. */
  const drinks = (river?.drinks ?? []).map(([x, side]) => ({ x, side }));
  function drinkMud(x: number, z: number): number {
    let m = 0;
    for (const d of drinks) {
      if (Math.abs(x - d.x) > 7) continue;
      const out = (z - zAt(d.x)) * d.side - halfAt(d.x);
      if (out < -0.8 || out > 5) continue;
      m = Math.max(m, 0.8 * (1 - smoothstep(2.5, 6.5, Math.hypot(x - d.x, out - 0.8))));
    }
    for (const [wx, wz, wr] of river?.worn ?? []) m = Math.max(m, 0.7 * (1 - smoothstep(wr * 0.4, wr, Math.hypot(x - wx, z - wz)))); // the trodden ground at the gateways
    return m;
  }

  /** 0..1 the ford's worn landings (#1060): the bank the tyres have trodden bare coming down to the water, muddiest a metre or so up from it. */
  function fordMud(x: number, z: number): number {
    if (!ford) return 0;
    const across = clamp(1 - (Math.abs(x - ford.x) - ford.half) / 1.5, 0, 1);
    if (across <= 0) return 0;
    const out = Math.abs(z - zAt(x)) - halfAt(x);
    return out < -0.5 || out > ford.landing ? 0 : clamp(1 - Math.abs(out - 1.2) / (ford.landing - 1.1), 0, 1) * across;
  }

  /** 0..1 how muddy the ground is at (x, z): the worn landing where the tyres come down to the crossing or the ford, on each bank, and the cattle's drinking places. */
  function mudAt(x: number, z: number): number {
    const worn = fordMud(x, z);
    if (!cross) return worn;
    const drink = Math.max(worn, drinkMud(x, z));
    const across = clamp(1 - (Math.abs(x - cross.x) - cross.half) / 1.5, 0, 1);
    if (across <= 0) return drink;
    const out = Math.abs(z - zAt(x)) - halfAt(x);
    // With shaped banks the landing is the whole ramp down to the water (`banks.landing` m), muddiest at its foot.
    const reach = banks ? banks.landing : 3.5;
    return Math.max(drink, out < -0.5 || out > reach ? 0 : clamp(1 - Math.abs(out - 1.2) / (reach - 1.1), 0, 1) * across);
  }

  /** The two mouths of the culvert (west, east): where the water goes in and comes out, facing along x. */
  const mouths = culvert
    ? [-1, 1].map((side) => {
        const x = culvert.x + side * (bridge ? bridge.halfWidth + LANE_BRIDGE.outer : culvert.half);
        return { x, z: zAt(x), side };
      })
    : [];

  /**
   * The crossing's one anchor (#999): its x is `layout.hill.river.crossing.x` and nothing else, its middle on the river's line, and `landing(side, out)` a
   * point `out` m beyond the water's edge on the north (-1) or south (1) bank. The posts, the gravel, the ruts, the map's label, `tp me to river` and the
   * frame budget's spot all stand from it. Null with no crossing.
   */
  let anchor: CrossingPlace | undefined;
  function crossing(): CrossingPlace | null {
    if (!cross) return null;
    if (anchor) return anchor; // worked out once: the sound asks for it every frame
    const z = zAt(cross.x);
    const half = halfAt(cross.x);
    anchor = { x: cross.x, z, half, reach: cross.half, landing: (side: number, out = 0) => ({ x: cross.x, z: z + side * (half + out) }) };
    return anchor;
  }

  /**
   * The ford's anchor (#1060), in the crossing's shape: its middle on the brook's line at `layout.hill.brook.ford.x`, `reach` m of level bed either
   * side along the brook, landings `back` m up each bank, and `landing(side, out)` a point `out` m beyond the water's edge on the north (-1) or south (1) bank. Null with no ford.
   */
  let fordAnchor: CrossingPlace | undefined;
  function fordPlace(): CrossingPlace | null {
    if (!ford) return null;
    if (fordAnchor) return fordAnchor;
    const z = zAt(ford.x);
    const half = halfAt(ford.x);
    fordAnchor = { x: ford.x, z, half, reach: ford.half, back: ford.landing, landing: (side: number, out = 0) => ({ x: ford.x, z: z + side * (half + out) }) };
    return fordAnchor;
  }

  /** Points along the line every `step` m, for the map and the water. */
  function line(step = 2): Array<{ x: number, z: number, half: number }> {
    const out: Array<{ x: number, z: number, half: number }> = [];
    for (let x = minX; x <= maxX + 1e-6; x += step) out.push({ x, z: zAt(x), half: halfAt(x) });
    return out;
  }

  return { minX, maxX, bridge: !!(culvert && b.bridge), zAt, depthAt, halfAt, waterDepthAt, cutAt, waterAt, fullness, culvert, mouths, levelAt, laidBack, span, line, crossing, ford: fordPlace, fordK, bends: bends_, bendAt, barAt, reliefAt, notchAt, banks, half: half0, depth: depth0, water: water0, river, riverK, crossK, levelK, mudAt, deepAt, drinks, riffles, pools, tailMeets, riffleK, steps, useGround: (fn) => { ground = river?.eastward ? fn : null; lower = null; profile = null; sinks = null; } };
}
