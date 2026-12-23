// Mowing (#76): the ride-on mower's blade and the lawns it cuts. The blade is a lever you engage (T): it turns only with the engine running, cuts
// only while the mower moves forward on grass, loads the engine and slows the drive in long grass, and thrown on gravel or tarmac it throws grit
// and dulls. The lawns are two plots (the yard's and the paddock's) as grids of cells; a pass stamps the deck's footprint, remembering the day
// and which way the mower was going, and the stripes grow back over a few days. Pure logic, no Three.js: the game feeds it where the mower is
// and what it is on, and draws what it says (world/mowView.ts). Tested in tests/mowing.test.js.

import { isInteger, prop } from '../core/saveData.ts';
import { laneLayout } from './mowLanes.ts';

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type MowParams = typeof DEFAULT_MOW_PARAMS;
/** What the blade asks and does this step (`MowBlade.update`). */
export interface BladeOut { cutting: boolean; load: number; drive: number; width: number; events: Array<{ type: string }> }
/** What the blade is told each step. */
export interface BladeStep { running: boolean; speed: number; hard: boolean; grass: number }
/** A lawn's cut cells as the farm keeps them. */
export interface LawnSave { cols: number; rows: number; cells: number[] }

export const DEFAULT_MOW_PARAMS = {
  cell: 0.5, // metres between cells of a lawn's grid
  deckWidth: 1.0, // metres across the blade cuts (a 42 inch deck, less the edges)
  deckLength: 0.5, // metres along its run that one step cuts, so a quick pass leaves no gaps between steps
  regrowDays: 5, // days for a cut stripe to grow out of sight (the longer grass is the harder it is to cut)
  minSpeed: 0.3, // m/s forward before the blade cuts anything
  spinUp: 1.2, // seconds for the blade to come up to speed once engaged (and to run down)
  idleLoad: 0.15, // the engine's load from just turning the blade (a governed load: it holds its revs and works harder, #1400)
  cutLoad: 0.3, // the load added at full speed through long grass
  fullSpeed: 1.2, // m/s at which cutting takes its full load, and past which the deck starts holding the mower back (#1400)
  paceBand: 0.4, // m/s over that across which the deck takes its share of the drive off, so long grass holds it near a walking pace
  maxDrag: 0.9, // the share of the drive the deck takes off past that pace in long grass
  gritRate: 4, // bits of grit a second thrown with the blade on a hard surface
  dullRate: 0.04, // dullness gained a second with the blade on a hard surface
  dullWidth: 0.35, // how much narrower a fully dull blade cuts
  dullLoad: 0.3, // and how much more load it puts on the engine
  doneShare: 0.85, // the share of the lawns' cells that must be cut today for the job to be done
};

export const MOW_PARAM_RANGES = {
  cell: [0.25, 1, 0.05],
  deckWidth: [0.5, 1.6, 0.05],
  deckLength: [0.2, 1.2, 0.05],
  regrowDays: [1, 20, 1],
  minSpeed: [0, 2, 0.05],
  spinUp: [0.2, 5, 0.1],
  idleLoad: [0, 0.6, 0.02],
  cutLoad: [0, 1, 0.05],
  fullSpeed: [0.5, 5, 0.1],
  paceBand: [0.1, 2, 0.05],
  maxDrag: [0, 0.9, 0.05],
  gritRate: [0, 20, 1],
  dullRate: [0, 0.5, 0.01],
  dullWidth: [0, 0.8, 0.05],
  dullLoad: [0, 1, 0.05],
  doneShare: [0.3, 1, 0.01],
};

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** The blade: its lever, how fast it is turning, how dull it is, and what it asks of the engine. */
export class MowBlade {
  declare p: MowParams;
  declare engaged: boolean;
  declare spin: number;
  declare dull: number;
  declare grit: number;
  declare out: BladeOut;

  constructor(params = { ...DEFAULT_MOW_PARAMS }) {
    this.p = params;
    this.engaged = false; // the lever is forward
    this.spin = 0; // 0 stopped to 1 at speed
    this.dull = 0; // 0 sharp to 1 blunt
    this.grit = 0; // seconds of grit owed
    this.out = { cutting: false, load: 0, drive: 1, width: params.deckWidth, events: [] };
  }

  /** The lever. It can only be put forward with the engine running. Returns whether it is forward now. */
  toggle(running: boolean): boolean {
    this.engaged = running ? !this.engaged : false;
    return this.engaged;
  }

  /**
   * One step. `s`: running (the engine), speed (m/s forward, negative backwards), hard (on tarmac, gravel or bare ground), grass (how long the
   * grass under the deck is, 0 just cut to 1 long). Returns `out`: cutting, load (0..1 on the engine), drive (a factor on the drive force),
   * width (metres cut now) and events ({ type: 'grit' }).
   */
  update(dt: number, s: BladeStep): BladeOut {
    const p = this.p;
    if (!s.running) this.engaged = false; // a stalled engine drops the blade
    const to = this.engaged ? 1 : 0;
    const step = dt / Math.max(0.05, p.spinUp);
    this.spin = clamp(this.spin + clamp(to - this.spin, -step, step), 0, 1);
    const events: Array<{ type: string }> = [];
    const cutting = this.spin >= 0.8 && s.speed >= p.minSpeed && !s.hard;
    const pull = cutting ? clamp(s.grass, 0, 1) * clamp(s.speed / p.fullSpeed, 0, 1) : 0;
    // Faster than a walking pace through long grass, the deck holds the mower back (#1400): below it the drive is all there, so it still climbs.
    const deck = cutting ? clamp(s.grass, 0, 1) * clamp((s.speed - p.fullSpeed) / p.paceBand, 0, 1) : 0;
    const load = clamp(this.spin * (p.idleLoad + this.dull * p.dullLoad * 0.5) + pull * p.cutLoad * (1 + this.dull * p.dullLoad), 0, 1);
    if (this.spin >= 0.5 && s.hard) {
      this.dull = clamp(this.dull + p.dullRate * dt, 0, 1);
      this.grit += p.gritRate * dt * (s.speed > 0.2 ? 1 : 0.3);
      while (this.grit >= 1) {
        this.grit -= 1;
        events.push({ type: 'grit' });
      }
    } else this.grit = 0;
    this.out = { cutting, load, drive: Math.max(0, 1 - p.maxDrag * deck * (1 + this.dull * p.dullLoad)), width: p.deckWidth * (1 - this.dull * p.dullWidth), events };
    return this.out;
  }

  /** Overnight the blade is sharpened (a bench job for it is a later idea). */
  sharpen(): void {
    this.dull = 0;
  }
}

/** A lawn: its rectangle and the cells of it that have been cut, each with the day and which way the mower was going (1 forward along the run, 2 back). */
export class Lawn {
  declare id: string;
  declare rect: Rect;
  declare cols: number;
  declare rows: number;
  declare day: Int32Array;
  declare dir: Uint8Array;

  constructor(id: string, rect: Rect, cell: number) {
    this.id = id;
    this.rect = rect;
    this.cols = Math.max(1, Math.ceil((rect.maxX - rect.minX) / cell));
    this.rows = Math.max(1, Math.ceil((rect.maxZ - rect.minZ) / cell));
    this.day = new Int32Array(this.cols * this.rows).fill(-1);
    this.dir = new Uint8Array(this.cols * this.rows);
  }

  get cells(): number {
    return this.cols * this.rows;
  }
}

export class MowGrid {
  declare p: MowParams;
  declare lawns: Lawn[];
  declare dirty: boolean;

  constructor(plots: Array<{ id: string; rect: Rect }>, params = { ...DEFAULT_MOW_PARAMS }) {
    this.p = params;
    this.lawns = plots.map((pl) => new Lawn(pl.id, pl.rect, params.cell));
    this.dirty = true; // the picture is out of date
  }

  get cells(): number {
    return this.lawns.reduce((n, l) => n + l.cells, 0);
  }

  lawnAt(x: number, z: number): Lawn | null {
    return this.lawns.find((l) => x >= l.rect.minX && x < l.rect.maxX && z >= l.rect.minZ && z < l.rect.maxZ) ?? null;
  }

  /** How long the grass is at (x, z) on `day`: 1 uncut (and off every lawn), down to 0 just cut, growing back over `regrowDays`. */
  longness(x: number, z: number, day: number): number {
    const l = this.lawnAt(x, z);
    if (!l) return 1;
    const c = Math.floor((x - l.rect.minX) / this.p.cell);
    const r = Math.floor((z - l.rect.minZ) / this.p.cell);
    const d = l.day[r * l.cols + c];
    return d < 0 ? 1 : clamp((day - d) / this.p.regrowDays, 0, 1);
  }

  /** The grass the deck is about to cut, averaged over three points across its front edge (just beyond what the last steps cut). */
  longnessUnder(x: number, z: number, heading: number, day: number): number {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const w = this.p.deckWidth * 0.4;
    const ahead = this.p.deckLength / 2 + 0.2;
    let sum = 0;
    for (const k of [-1, 0, 1]) sum += this.longness(x + fz * k * w + fx * ahead, z - fx * k * w + fz * ahead, day);
    return sum / 3;
  }

  /** Cuts the deck's footprint centred at (x, z) going `heading` (radians, forward is (sin, cos)), `width` metres across, on `day`. Returns the cells cut. */
  cut(x: number, z: number, heading: number, width: number, day: number): number {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const half = width / 2;
    const halfLen = this.p.deckLength / 2;
    const reach = Math.hypot(half, halfLen);
    const along = Math.abs(fz) >= Math.abs(fx) ? fz : fx;
    const dir = along >= 0 ? 1 : 2;
    let n = 0;
    for (const l of this.lawns) {
      const { rect } = l;
      if (x + reach < rect.minX || x - reach > rect.maxX || z + reach < rect.minZ || z - reach > rect.maxZ) continue;
      const c0 = Math.max(0, Math.floor((x - reach - rect.minX) / this.p.cell));
      const c1 = Math.min(l.cols - 1, Math.floor((x + reach - rect.minX) / this.p.cell));
      const r0 = Math.max(0, Math.floor((z - reach - rect.minZ) / this.p.cell));
      const r1 = Math.min(l.rows - 1, Math.floor((z + reach - rect.minZ) / this.p.cell));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const dx = rect.minX + (c + 0.5) * this.p.cell - x;
          const dz = rect.minZ + (r + 0.5) * this.p.cell - z;
          const lateral = dx * fz - dz * fx;
          const forward = dx * fx + dz * fz;
          if (Math.abs(lateral) > half || Math.abs(forward) > halfLen) continue;
          const i = r * l.cols + c;
          if (l.day[i] === day && l.dir[i] === dir) continue;
          l.day[i] = day;
          l.dir[i] = dir;
          n++;
        }
      }
    }
    if (n) this.dirty = true;
    return n;
  }

  /** How much of the lawns was cut on `day`, 0..1. */
  share(day: number): number {
    let cut = 0;
    for (const l of this.lawns) for (let i = 0; i < l.day.length; i++) if (l.day[i] === day) cut++;
    return cut / Math.max(1, this.cells);
  }

  /** Whether enough was cut today for the job. */
  done(day: number): boolean {
    return this.share(day) >= this.p.doneShare;
  }

  /** How strong the stripe on a cell shows on `day`: 1 cut today, fading to 0 when the grass has grown back (and 0 uncut). */
  stripe(lawn: Pick<Lawn, 'day'>, i: number, day: number): number {
    const d = lawn.day[i];
    return d < 0 ? 0 : clamp(1 - (day - d) / this.p.regrowDays, 0, 1);
  }

  /** Everything grows back at once (the debug panel). */
  clear(): void {
    for (const l of this.lawns) {
      l.day.fill(-1);
      l.dir.fill(0);
    }
    this.dirty = true;
  }

  /** Cuts every cell on `day` (the debug panel), in alternate lanes up and down the lawn (mowLanes.ts). */
  cutAll(day: number): void {
    for (const l of this.lawns) {
      const lanes = laneLayout(l, this.p.cell);
      l.day.fill(day);
      for (let i = 0; i < l.dir.length; i++) l.dir[i] = (lanes.lane[i] % 2) + 1;
    }
    this.dirty = true;
  }

  /** What the farm keeps: for each lawn the cut cells (index, day and direction) that have not grown back. */
  toJSON(): Record<string, LawnSave> {
    const out: Record<string, LawnSave> = {};
    for (const l of this.lawns) {
      const cells: number[] = [];
      for (let i = 0; i < l.day.length; i++) if (l.day[i] >= 0) cells.push(i, l.day[i], l.dir[i]);
      out[l.id] = { cols: l.cols, rows: l.rows, cells };
    }
    return out;
  }

  /** Puts a save back on `day`: a cell cut `regrowDays` or more ago has grown over, and a lawn whose shape changed is forgotten. */
  restore(save: unknown, day: number): void {
    this.clear();
    if (!save || typeof save !== 'object') return;
    for (const l of this.lawns) {
      const s = prop(save, l.id);
      const cells = prop(s, 'cells');
      if (!s || prop(s, 'cols') !== l.cols || prop(s, 'rows') !== l.rows || !Array.isArray(cells)) continue;
      for (let k = 0; k + 2 < cells.length; k += 3) {
        const [i, d, dir]: unknown[] = [cells[k], cells[k + 1], cells[k + 2]];
        if (!isInteger(i) || !isInteger(d) || i < 0 || i >= l.day.length || d < 0 || day - d >= this.p.regrowDays) continue;
        l.day[i] = d;
        l.dir[i] = dir === 2 ? 2 : 1;
      }
    }
    this.dirty = true;
  }

  describe(day: number): string {
    return `${Math.round(this.share(day) * 100)}% of the lawns cut today (needs ${Math.round(this.p.doneShare * 100)}%)`;
  }
}

/** The lawns for a layout: the yard's and the paddock's, from `layout.lawns` (an object of id to rectangle). */
export function lawnPlots(layout: { lawns?: Record<string, Rect> | null }): Array<{ id: string; rect: Rect }> {
  return Object.entries(layout.lawns ?? {}).map(([id, rect]) => ({ id, rect }));
}
