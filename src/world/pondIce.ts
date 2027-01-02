// Ice on the farm's still water and on the edges of its running water in a frost (#248). Pure, no Three.js. Both are PuddleIce underneath
// (puddleIce.js): the same freezing and melting with the temperature, the same grip, crack and break-through. What differs is the shape.
//
// A pond freezes in cells a few metres square, so a quad that breaks through opens a hole where it went in, not the whole pond, and its ice
// stops where the water shallows at the bank: a margin of open water and slush, as a real pond has in a frost.
//
// A river or a stream freezes only at its edges, and only in a hard frost: a shelf along each bank, wider the harder the frost, and never
// in the middle, where the water runs.
import { PuddleIce, DEFAULT_PUDDLE_ICE_PARAMS } from './puddleIce.ts';
import { pondsOf, pondShape, pondSheet, POND, type LandmarkPlace } from './fieldLandmarks.ts';

type At = (x: number, z: number) => number;
type Dish = { x: number; z: number; rx: number; rz: number; depth: number; water: number };
/** A still water for `PondIce`: its middle, its dish's radii, where its surface stands and how deep its water is (0..1). */
export interface Pond { name: string; x: number; z: number; rx: number; rz: number; level: number; waterAt: At }
/** A running water for `RiverIce`. */
export interface RunningWater { name: string; minX: number; maxX: number; zAt(x: number): number; waterAt: At; surfaceAt(x: number): number }
/** The ground's shapes the farm's waters are read from. */
export interface WaterHeights {
  heightAt?: At | null;
  hill?: {
    pond?: Dish | null;
    pondCut: At;
    stream?: unknown;
    streamZ?: ((x: number) => number) | null;
    pasture: { minX: number; maxX: number };
    west?: { minX: number } | null;
    halfAt(x: number): number;
    waterAt: At;
    waterDepthAt(x: number): number;
  } | null;
  woods?: { pond?: Dish | null; pondCut: At } | null;
  quarry?: { pond?: Dish | null; pondCut: At } | null;
  brook?: { minX: number; maxX: number; zAt(x: number): number; waterAt: At; waterDepthAt(x: number): number; levelAt?(x: number): number; span?(): { x: number; face: number } | null } | null;
}
/** A cell of a pond's ice. */
interface PondCell { x: number; z: number; pond: number }
/** A stretch of a river's bank. */
interface BankSeg { x: number; z: number; zc: number; side: number; half: number; river: number }

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const DEFAULT_POND_ICE_PARAMS = {
  ...DEFAULT_PUDDLE_ICE_PARAMS, // its gripSlip is not tuned here: a wheel on any ice grips as on a puddle's ("Puddle ice", IceSet)
  freezeSeconds: 150, // seconds to freeze over from open water to full thickness in a hard frost: a pond holds more than a puddle
  meltSeconds: 240, // seconds for full ice to melt a few degrees above freezing
  strength: 2600, // newtons a wheel can put on full-thickness pond ice for a second before it gives
  openSeconds: 240, // after it breaks a hole stays open at least this long
  cell: 3, // m: the side of a cell of ice; one that breaks opens a hole this size
  margin: 0.5, // how deep the water (0..1, as the terrain gives it) has to be for ice: shallower, at the bank, is open water and slush
};

export const POND_ICE_PARAM_RANGES = {
  freezeBelow: [-5, 2, 0.5],
  meltAbove: [-2, 8, 0.5],
  freezeSeconds: [5, 600, 5],
  meltSeconds: [10, 900, 10],
  skin: [0.02, 0.6, 0.01],
  strength: [300, 8000, 50],
  speedWeight: [0, 0.5, 0.01],
  crackAt: [0.1, 0.9, 0.05],
  openSeconds: [0, 900, 10],
  cell: [1, 6, 0.5],
  margin: [0.05, 0.8, 0.05],
};

export const DEFAULT_RIVER_ICE_PARAMS = {
  ...DEFAULT_PUDDLE_ICE_PARAMS, // and the same grip as the puddles' ice
  freezeBelow: -2, // °C: running water only grows ice at its edges in a hard frost
  meltAbove: 0.5, // °C: above this it goes
  freezeSeconds: 120, // seconds to grow the full shelf in a hard frost
  meltSeconds: 120, // seconds for a full shelf to go a few degrees above freezing
  strength: 900, // newtons: a shelf is thin and gives under a wheel almost at once
  openSeconds: 180, // a broken stretch stays open at least this long
  seg: 3, // m along the bank of one stretch of shelf; one that breaks opens that much
  shelf: 0.3, // how far across the water (from each bank towards the middle, as a share of that side) the shelf reaches at full thickness
};

export const RIVER_ICE_PARAM_RANGES = {
  freezeBelow: [-8, 1, 0.5],
  meltAbove: [-2, 8, 0.5],
  freezeSeconds: [5, 600, 5],
  meltSeconds: [10, 900, 10],
  skin: [0.02, 0.6, 0.01],
  strength: [100, 6000, 50],
  speedWeight: [0, 0.5, 0.01],
  crackAt: [0.1, 0.9, 0.05],
  openSeconds: [0, 900, 10],
  seg: [1, 8, 0.5],
  shelf: [0, 0.45, 0.01],
};

/** The most a shelf may reach across its side of the water, whatever the tuning: the middle stays open. */
export const RIVER_MIDDLE = 0.5;

/**
 * How deep the water stands in a pond dish, 0..1, from how far the dish is cut into the ground there: 0 where the cut is no deeper than the
 * water's surface, 1 at half the water's depth and below (the same rule as hill.js's and woods.ts's ponds).
 */
export function pondWater(cut: number, depth: number, water: number): number {
  return clamp((cut - (depth - water)) / (water * 0.5), 0, 1);
}

/**
 * The farm's still water, for PondIce: the Wet Meadow's pond (the hill's), the wood's, the Old Pit's and Far Field's. Each pond's own water only,
 * so a stream beside one is not part of it.
 */
export function farmPonds(layout: { fieldLandmarks: LandmarkPlace[] }, heights: WaterHeights): Pond[] {
  const level = (x: number, z: number, water: number): number => (heights.heightAt ? heights.heightAt(x, z) + water : water); // the water's surface, as the pond builders lay it
  const own = (name: string, pond: Dish, cut: At): Pond => ({
    name, x: pond.x, z: pond.z, rx: pond.rx, rz: pond.rz, level: level(pond.x, pond.z, pond.water), waterAt: (x: number, z: number) => pondWater(cut(x, z), pond.depth, pond.water),
  });
  const out: Pond[] = [];
  const { hill, woods, quarry } = heights;
  if (hill?.pond) out.push(own('the Wet Meadow pond', hill.pond, hill.pondCut));
  if (woods?.pond) out.push(own("the wood's pond", woods.pond, woods.pondCut));
  if (quarry?.pond) out.push(own("the pit's pond", quarry.pond, quarry.pondCut));
  for (const l of pondsOf(layout)) {
    // Its water as it is drawn (#1686), which on a slope stops short of where the dish alone would have it on one side and goes past it on the other.
    const { heightAt } = heights;
    const sheet = heightAt ? pondSheet(l, heightAt) : null;
    const waterAt = (x: number, z: number): number => (sheet && heightAt ? (sheet.covers(x, z) ? clamp((sheet.level - heightAt(x, z)) / (POND.water * 0.5), 0, 1) : 0) : pondShape(l).waterAt(x, z));
    out.push({ name: "Far Field's pond", x: l.at[0], z: l.at[1], rx: l.rx * POND.reach, rz: l.rz * POND.reach, level: level(l.at[0], l.at[1], POND.water), waterAt });
  }
  return out;
}

/** The farm's running water, for RiverIce: the river (brook.js) and the hill's stream with its ford (hill.js). */
export function farmRivers(heights: WaterHeights): RunningWater[] {
  const out: RunningWater[] = [];
  const { brook, hill } = heights;
  const surface = (zAt: (x: number) => number, depthAt: (x: number) => number) => (x: number): number => (heights.heightAt ? heights.heightAt(x, zAt(x)) : 0) + depthAt(x); // where the water stands, as hillProps draws it
  const river = brook && surface(brook.zAt, brook.waterDepthAt);
  const arch = brook?.span?.();
  // By the lane's bridge (#1724) the ground at the brook's middle climbs to the road and the water doesn't, so there it is asked where it stands.
  const riverAt = (x: number): number => (arch && brook?.levelAt && Math.abs(x - arch.x) < arch.face + 1.1 ? brook.levelAt(x) : river ? river(x) : 0);
  if (brook) out.push({ name: 'the river', minX: brook.minX, maxX: brook.maxX, zAt: brook.zAt, waterAt: brook.waterAt, surfaceAt: riverAt });
  const streamZ = hill?.streamZ;
  if (hill?.stream && streamZ) {
    const minX = Math.min(hill.pasture.minX, hill.west?.minX ?? Infinity);
    // Only the stream's own water: the pond in the hill's water is not running.
    const waterAt = (x: number, z: number): number => (Math.abs(z - streamZ(x)) <= hill.halfAt(x) + 1.5 ? hill.waterAt(x, z) : 0);
    out.push({ name: 'the stream', minX: minX - 2, maxX: hill.pasture.maxX + 2, zAt: streamZ, waterAt, surfaceAt: surface(streamZ, hill.waterDepthAt) });
  }
  return out;
}

/**
 * The ice on a set of ponds. Each pond is `{ name, x, z, rx, rz, waterAt(x, z) }`: its middle, its radii (the dish's reach, which the water
 * is inside) and how deep its water is (0..1).
 */
export class PondIce extends PuddleIce {
  declare puddles: PondCell[];
  declare params: typeof DEFAULT_POND_ICE_PARAMS;
  declare ponds: Pond[];
  declare grids: Array<{ x0: number; z0: number; nx: number; nz: number; index: Int32Array }>;

  constructor(ponds: Pond[], params = { ...DEFAULT_POND_ICE_PARAMS }) {
    const cells: PondCell[] = [];
    const grids = ponds.map((pond, n) => {
      const c = params.cell;
      const nx = Math.ceil((pond.rx * 2.6) / c);
      const nz = Math.ceil((pond.rz * 2.6) / c);
      const x0 = pond.x - (nx * c) / 2;
      const z0 = pond.z - (nz * c) / 2;
      const index = new Int32Array(nx * nz).fill(-1);
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          // A cell is kept if any of its corners or its middle is in water deep enough to freeze.
          const pts = [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]];
          if (!pts.some(([a, b]) => pond.waterAt(x0 + (i + a) * c, z0 + (j + b) * c) >= params.margin)) continue;
          index[j * nx + i] = cells.length;
          cells.push({ x: x0 + (i + 0.5) * c, z: z0 + (j + 0.5) * c, pond: n });
        }
      }
      return { x0, z0, nx, nz, index };
    });
    super(cells, params.cell, params);
    this.ponds = ponds;
    this.grids = grids;
  }

  /** The pond whose dish (x, z) is in, or -1. */
  pondAt(x: number, z: number): number {
    for (let n = 0; n < this.ponds.length; n++) {
      const p = this.ponds[n];
      if (Math.abs(x - p.x) <= p.rx * 1.3 && Math.abs(z - p.z) <= p.rz * 1.3) return n;
    }
    return -1;
  }

  /** The cell under (x, z), or -1. */
  cellAt(x: number, z: number): number {
    const n = this.pondAt(x, z);
    if (n < 0) return -1;
    const g = this.grids[n];
    const c = this.params.cell;
    const i = Math.floor((x - g.x0) / c);
    const j = Math.floor((z - g.z0) / c);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return -1;
    return g.index[j * g.nx + i];
  }

  /** How much of the water at (x, z) is under ice, 0..1: none in the open margin at the bank or in a hole, all of it on thick enough ice. */
  override coverAt(x: number, z: number): number {
    const i = this.cellAt(x, z);
    if (i < 0 || !this.isIce(i)) return 0;
    const m = this.params.margin;
    return smoothstep(m, m + 0.2, this.ponds[this.puddles[i].pond].waterAt(x, z));
  }

  override iceIndexAt(x: number, z: number): number {
    const i = this.cellAt(x, z);
    return i >= 0 && this.isIce(i) && this.coverAt(x, z) > 0 ? i : -1;
  }

  /** Whether pond `n` is frozen over: most of its cells are ice. */
  frozen(n: number): boolean {
    let ice = 0;
    let all = 0;
    for (let i = 0; i < this.puddles.length; i++) {
      if (this.puddles[i].pond !== n) continue;
      all++;
      if (this.isIce(i)) ice++;
    }
    return all > 0 && ice / all > 0.6;
  }

  /** The nearest frozen pond within `reach` m of (x, z), or null: for the girls to say so. */
  frozenNear(x: number, z: number, reach: number): Pond | null {
    let best: Pond | null = null;
    let bestD = reach;
    for (let n = 0; n < this.ponds.length; n++) {
      const p = this.ponds[n];
      const d = Math.max(0, Math.hypot(x - p.x, z - p.z) - Math.max(p.rx, p.rz));
      if (d <= bestD && this.frozen(n)) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  override describe(): string {
    return this.ponds.map((p, n) => {
      const mine = this.puddles.map((c, i) => (c.pond === n ? i : -1)).filter((i) => i >= 0);
      const ice = mine.filter((i) => this.isIce(i)).length;
      const thick = Math.max(0, ...mine.map((i) => this.thickness[i]));
      return `${p.name}: ${ice} of ${mine.length} frozen, thickest ${Math.round(thick * 100)}%`;
    }).join('; ');
  }
}

/**
 * The ice along the edges of the running water. Each river is `{ name, minX, maxX, zAt(x), waterAt(x, z) }`; the stretches of bank (`seg`
 * m long, one each side) are found once, at the start, by walking out from the middle to the water's edge.
 */
export class RiverIce extends PuddleIce {
  declare puddles: BankSeg[];
  declare params: typeof DEFAULT_RIVER_ICE_PARAMS;
  declare rivers: Array<Pick<RunningWater, 'minX' | 'maxX' | 'zAt' | 'waterAt'>>;
  declare lines: Array<{ first: number; count: number }>;

  constructor(rivers: Array<Pick<RunningWater, 'minX' | 'maxX' | 'zAt' | 'waterAt'>>, params = { ...DEFAULT_RIVER_ICE_PARAMS }) {
    const segs: BankSeg[] = [];
    const lines = rivers.map((r, n) => {
      const s = params.seg;
      const count = Math.max(0, Math.floor((r.maxX - r.minX) / s));
      const first = segs.length;
      for (let k = 0; k < count; k++) {
        const x = r.minX + (k + 0.5) * s;
        const zc = r.zAt(x);
        const reach = (side: number): number => {
          let d = 0;
          while (d < 30 && r.waterAt(x, zc + side * (d + 0.1)) > 0.02) d += 0.1;
          return d;
        };
        const water = r.waterAt(x, zc) > 0.02;
        for (const side of [-1, 1]) segs.push({ x, z: zc + side * (water ? reach(side) : 0), zc, side, half: water ? reach(side) : 0, river: n });
      }
      return { first, count };
    });
    super(segs, params.seg, params);
    this.rivers = rivers;
    this.lines = lines;
  }

  /** The stretch of bank at (x, z) on river `n`'s side of its middle, or -1. */
  segAt(n: number, x: number, z: number): number {
    const r = this.rivers[n];
    const l = this.lines[n];
    const k = Math.floor((x - r.minX) / this.params.seg);
    if (k < 0 || k >= l.count) return -1;
    const base = l.first + k * 2;
    return z < r.zAt(x) ? base : base + 1; // the river's middle here, not at the stretch's centre: it runs at a slant
  }

  /** How far across its side of the water a shelf of this thickness reaches, as a share of that side: never past the middle's edge. */
  reach(i: number): number {
    return Math.min(RIVER_MIDDLE, this.params.shelf) * clamp(this.thickness[i], 0, 1);
  }

  /** How much of the water at (x, z) is under ice: a shelf from the bank, the middle always open. */
  override coverAt(x: number, z: number): number {
    let c = 0;
    for (let n = 0; n < this.rivers.length; n++) {
      const i = this.segAt(n, x, z);
      if (i < 0 || !this.isIce(i)) continue;
      const s = this.puddles[i];
      if (s.half <= 0) continue;
      const across = Math.abs(z - this.rivers[n].zAt(x)) / s.half; // 0 in the middle (here, not at the stretch's centre), 1 at the bank
      if (across > 1.15) continue;
      const from = 1 - this.reach(i);
      c = Math.max(c, smoothstep(from, from + 0.06, across));
    }
    return c;
  }

  override iceIndexAt(x: number, z: number): number {
    for (let n = 0; n < this.rivers.length; n++) {
      const i = this.segAt(n, x, z);
      if (i >= 0 && this.isIce(i) && this.coverAt(x, z) > 0) return i;
    }
    return -1;
  }

  override describe(): string {
    const ice = this.thickness.filter((_, i) => this.isIce(i) && this.puddles[i].half > 0).length;
    const all = this.puddles.filter((s) => s.half > 0).length;
    const thick = Math.max(0, ...this.thickness);
    return `${ice} of ${all} stretches of bank with ice, the shelf ${Math.round(Math.min(RIVER_MIDDLE, this.params.shelf) * thick * 100)}% of the way to the middle`;
  }
}

/** The puddles', the ponds' and the rivers' ice as one, for the quad: how much is under a wheel, and the wheel's weight on whichever it is. */
export class IceSet {
  declare sets: PuddleIce[];
  declare params: PuddleIce['params'];

  constructor(sets: Array<PuddleIce | null | undefined>) {
    this.sets = sets.filter((s) => !!s);
    this.params = this.sets[0]?.params ?? DEFAULT_PUDDLE_ICE_PARAMS;
  }

  coverAt(x: number, z: number): number {
    let c = 0;
    for (const s of this.sets) c = Math.max(c, s.coverAt(x, z));
    return c;
  }

  load(x: number, z: number, load: number, speed: number, dt: number): 'crack' | 'break' | null {
    for (const s of this.sets) if (s.iceIndexAt(x, z) >= 0) return s.load(x, z, load, speed, dt);
    return null;
  }

  /** What cracked and broke since last asked (nothing reads them yet but the quad's own hits; taken each frame so they don't pile up). */
  take(): ReturnType<PuddleIce['take']> {
    return this.sets.flatMap((s) => s.take());
  }
}
