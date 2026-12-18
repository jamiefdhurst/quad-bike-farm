// Snow the blade clears (#1344). The ground's snow is one number for the whole farm (`cover`, weather.ts); this grid says how far each metre
// of it has been scraped off by the RB300's snow blade, and how much snow has been pushed up beside the strip, so the cover can lie deeper in
// some places than others. A pass takes most of the snow off (a thin dusting stays under the rubber edge), an angled blade clears a narrower
// strip and throws all of it to the side it faces, a straight one spills half each way, and fresh snow falling fills the strip back in. When
// the snow has all melted the grid is wiped. Nothing of it is saved.
//
// Pure: no Three.js. The cells are held in one RGBA byte array, a texel a cell (red how far it is cleared, green the ridge on it), so the view
// (snowClearView.ts) hands it to the ground's shader as it is and uploads only the rows that changed. It is made the first time the blade
// touches snow, so a farm that never ploughs keeps no grid at all.

/** Metres a side of each cell of the grid (fixed: the texture's size follows it). */
export const SNOW_CLEAR_CELL = 1;

export const DEFAULT_SNOW_CLEAR_PARAMS = {
  scrape: 0.53, // metres of blade over a cell that take all but 1/e of its snow (one pass over a 1 m cell takes about 85% off)
  ridgeWidth: 0.6, // metres beside the strip that the pushed snow piles up in
  refillSeconds: 240, // seconds of heavy snow (1) to fill a cleared strip back in
  minSpeed: 0.3, // m/s forward before the blade pushes anything
  pushLoad: 0.7, // the engine's load pushing full-depth snow at fullSpeed
  fullSpeed: 3, // m/s at which pushing takes its full load
  packSeconds: 6, // seconds of pushing full-depth snow to pack the blade's face full
  shedSeconds: 1.2, // seconds for it to slide off once the blade is up
  tidyEvery: 0.5, // seconds between passes over the cleared cells for the snow falling into them and melting
};

export type SnowClearParams = typeof DEFAULT_SNOW_CLEAR_PARAMS;

type XZ = { x: number, z: number };

/** The cells changed since the view last took them. */
export interface DirtyCells { c0: number; c1: number; r0: number; r1: number }

export const SNOW_CLEAR_PARAM_RANGES = {
  scrape: [0.1, 3, 0.01],
  ridgeWidth: [0.2, 2, 0.05],
  refillSeconds: [20, 1200, 10],
  minSpeed: [0, 2, 0.05],
  pushLoad: [0, 1, 0.05],
  fullSpeed: [0.5, 8, 0.1],
  packSeconds: [1, 30, 0.5],
  shedSeconds: [0.2, 6, 0.1],
  tidyEvery: [0.1, 3, 0.1],
};

/** A ridge texel of 255 stands for this much snow, in the same units as the ground's cover (1 is the farm's full snow). */
export const RIDGE_MAX = 2;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const overlap = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

export class SnowClear {
  declare p: SnowClearParams;
  declare cell: number;
  declare minX: number;
  declare minZ: number;
  declare cols: number;
  declare rows: number;
  declare data: Uint8Array | null;
  declare cl: Float32Array;
  declare rg: Float32Array;
  declare touched: Set<number>;
  declare dirty: DirtyCells | null;
  declare since: number;
  declare lastCover: number | null;

  /** `bounds`: { minX, maxX, minZ, maxZ } of the farm's ground (groundBounds in groundTiles.ts). */
  constructor({ bounds, params = { ...DEFAULT_SNOW_CLEAR_PARAMS }, cell = SNOW_CLEAR_CELL }: {
    bounds: { minX: number, maxX: number, minZ: number, maxZ: number }, params?: SnowClearParams, cell?: number,
  }) {
    this.p = params;
    this.cell = cell;
    this.minX = bounds.minX;
    this.minZ = bounds.minZ;
    this.cols = Math.ceil((bounds.maxX - bounds.minX) / this.cell);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ) / this.cell);
    this.data = null; // RGBA bytes, a texel a cell, for the texture: made the first time anything is cleared
    this.cl = new Float32Array(0); // how far each cell is cleared and its ridge, in floats: the fill and the melt add up far less than a byte a tidy
    this.rg = new Float32Array(0); // (empty until the grid is made, and read only once it is)
    this.touched = new Set(); // the cells with anything in them, so the tidy and the fill pass only over those
    this.dirty = null; // { c0, c1, r0, r1 } the cells changed since the view last took them
    this.since = 0;
    this.lastCover = null;
  }

  /** The grid's bytes, made on first use. */
  ensure(): Uint8Array {
    if (!this.data) {
      const data = new Uint8Array(this.cols * this.rows * 4);
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      this.data = data;
      this.cl = new Float32Array(this.cols * this.rows);
      this.rg = new Float32Array(this.cols * this.rows);
      return data;
    }
    return this.data;
  }

  /** The cell at (x, z), or -1 off the grid. */
  index(x: number, z: number): number {
    const c = Math.floor((x - this.minX) / this.cell);
    const r = Math.floor((z - this.minZ) / this.cell);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  /** How far cell `i` is cleared, 0 to 1. */
  clearedAt(i: number): number {
    return this.data && i >= 0 ? this.cl[i] : 0;
  }

  /** The ridge on cell `i`, in cover units. */
  ridgeAt(i: number): number {
    return this.data && i >= 0 ? this.rg[i] : 0;
  }

  /** The snow at (x, z) when the farm's cover is `cover`: thinner where it has been cleared, deeper on a ridge. What the grip reads. */
  coverAt(x: number, z: number, cover: number): number {
    if (!this.data || cover <= 0) return cover;
    const i = this.index(x, z);
    if (i < 0) return cover;
    return cover * (1 - this.clearedAt(i)) + this.ridgeAt(i);
  }

  set(i: number, cleared: number, ridge: number): void {
    const cl = (this.cl[i] = clamp01(cleared));
    const rg = (this.rg[i] = Math.min(Math.max(ridge, 0), RIDGE_MAX));
    if (cl < 1e-4 && rg < 1e-4) {
      this.cl[i] = this.rg[i] = 0;
      this.touched.delete(i);
    } else this.touched.add(i);
    // The texture only hears of a change it can show: most tidies move a cell by less than a byte.
    const d = this.data;
    if (!d) throw new TypeError('no snow grid to set a cell of'); // (only ever set once it is made)
    const r = Math.round(this.cl[i] * 255);
    const g = Math.round((this.rg[i] / RIDGE_MAX) * 255);
    if (d[i * 4] === r && d[i * 4 + 1] === g) return;
    d[i * 4] = r;
    d[i * 4 + 1] = g;
    this.mark(i % this.cols, Math.floor(i / this.cols));
  }

  mark(c: number, r: number): void {
    const d = this.dirty;
    if (!d) this.dirty = { c0: c, c1: c, r0: r, r1: r };
    else {
      if (c < d.c0) d.c0 = c;
      if (c > d.c1) d.c1 = c;
      if (r < d.r0) d.r0 = r;
      if (r > d.r1) d.r1 = r;
    }
  }

  /** The changed cells since the last call, for the view to upload (null if none). */
  takeDirty(): DirtyCells | null {
    const d = this.dirty;
    this.dirty = null;
    return d;
  }

  /**
   * The blade dragged from `a` to `b` ({ x, z }, the middle of its foot), `width` metres end to end, swung `yaw` radians on its pin (positive
   * throws the snow to the left), over a farm under `cover`. Clears the strip under it and piles what it moved along the side it throws to.
   * Returns { depth, moved }: the snow it met (mean, cover units) and how much it shifted (cover units times square metres).
   */
  clearAlong(a: XZ, b: XZ, { width, yaw = 0, cover }: { width: number, yaw?: number, cover: number }): { depth: number, moved: number } {
    const out = { depth: 0, moved: 0 };
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-4 || cover <= 0.01) return out;
    this.ensure();
    const p = this.p;
    const cell = this.cell;
    const fx = (b.x - a.x) / len;
    const fz = (b.z - a.z) / len;
    const lx = fz; // the rider's left, looking along the way it goes (y up, three.js's turn)
    const lz = -fx;
    const half = (width * Math.abs(Math.cos(yaw))) / 2; // an angled blade sweeps a narrower strip
    const throwLeft = yaw > 0.01 ? 1 : yaw < -0.01 ? 0 : 0.5; // the share thrown to the left; a straight blade spills half each way
    const reach = half + p.ridgeWidth + cell;
    const c0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - this.minX) / cell));
    const c1 = Math.min(this.cols - 1, Math.floor((Math.max(a.x, b.x) + reach - this.minX) / cell));
    const r0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach - this.minZ) / cell));
    const r1 = Math.min(this.rows - 1, Math.floor((Math.max(a.z, b.z) + reach - this.minZ) / cell));
    const h = cell / 2;
    const area = cell * cell;
    const ridgeCells: number[] = [];
    let met = 0;
    let metW = 0;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cx = this.minX + (c + 0.5) * cell - a.x;
        const cz = this.minZ + (r + 0.5) * cell - a.z;
        const along = cx * fx + cz * fz;
        const alongIn = overlap(along - h, along + h, 0, len); // metres of this step's run over the cell
        if (alongIn <= 0) continue;
        const side = cx * lx + cz * lz;
        const i = r * this.cols + c;
        const under = overlap(side - h, side + h, -half, half) / cell; // the share of the cell's width the blade passes over
        if (under > 0) {
          const cl = this.clearedAt(i);
          const rg = this.ridgeAt(i);
          const snow = cover * (1 - cl) + rg;
          const f = 1 - Math.exp(-(alongIn * under) / p.scrape);
          this.set(i, 1 - (1 - cl) * (1 - f), rg * (1 - f));
          out.moved += snow * f * area; // the share of the cell's snow taken off this step
          met += snow * alongIn * under;
          metW += alongIn * under;
        }
        const left = overlap(side - h, side + h, half, half + p.ridgeWidth) / cell;
        const right = overlap(side - h, side + h, -half - p.ridgeWidth, -half) / cell;
        const w = (left * throwLeft + right * (1 - throwLeft)) * (alongIn / cell);
        if (w > 0) ridgeCells.push(i, w);
      }
    }
    out.depth = metW > 0 ? met / metW : 0;
    if (out.moved > 0 && ridgeCells.length) {
      // What was moved lands on the cells beside the strip, each taking its share by how much of the band (and of the side it is thrown to)
      // lies in it, as a depth over the whole cell: nothing is lost or made. The cell's own snow stays under it.
      let total = 0;
      for (let k = 1; k < ridgeCells.length; k += 2) total += ridgeCells[k];
      for (let k = 0; k < ridgeCells.length; k += 2) {
        const i = ridgeCells[k];
        this.set(i, this.clearedAt(i), this.ridgeAt(i) + (out.moved * ridgeCells[k + 1]) / total / area);
      }
    }
    return out;
  }

  /**
   * Time passing over a farm under `cover` with `snow` falling (0..1): fresh snow fills the cleared cells back in, the ridges go down with the
   * cover as it melts, and once it has all gone the grid is wiped. Runs over the cells in use every `tidyEvery` seconds.
   */
  update(dt: number, snow: number, cover: number): void {
    if (!this.data || !this.touched.size) {
      this.lastCover = cover;
      return;
    }
    this.since += dt;
    if (this.since < this.p.tidyEvery) return;
    const step = this.since;
    this.since = 0;
    if (cover <= 0.01) {
      this.fill();
      this.lastCover = cover;
      return;
    }
    const fillBy = (snow * step) / Math.max(1, this.p.refillSeconds);
    const melt = this.lastCover !== null && cover < this.lastCover ? cover / this.lastCover : 1;
    this.lastCover = cover;
    if (fillBy <= 0 && melt >= 1) return;
    for (const i of [...this.touched]) this.set(i, this.clearedAt(i) - fillBy, this.ridgeAt(i) * melt);
  }

  /** Every cell back under the snow (the console's `plough fill`, and the melt). */
  fill(): void {
    if (!this.data) return;
    for (const i of [...this.touched]) this.set(i, 0, 0);
    this.touched.clear();
  }

  /** Clears every cell within `radius` of (x, z) to `cleared` (the console's `plough yard`). */
  clearCircle(x: number, z: number, radius: number, cleared = 0.9): void {
    this.ensure();
    this.forCircle(x, z, radius, (i) => this.set(i, Math.max(cleared, this.clearedAt(i)), 0));
  }

  /** How much of the ground within `radius` of (x, z) has been cleared, 0 to 1 (the mean of its cells). */
  shareCleared(x: number, z: number, radius: number): number {
    if (!this.data) return 0;
    let sum = 0;
    let n = 0;
    this.forCircle(x, z, radius, (i) => {
      sum += this.clearedAt(i);
      n++;
    });
    return n ? sum / n : 0;
  }

  /** The cells within `radius` of (x, z), as indices, for `shareOf` (the snow job's yard). */
  cellsInCircle(x: number, z: number, radius: number): number[] {
    const out: number[] = [];
    this.forCircle(x, z, radius, (i) => out.push(i));
    return out;
  }

  /** The cells whose middles lie in the rectangle, as indices, for `shareOf` (the snow job's drive). */
  cellsInRect(minX: number, maxX: number, minZ: number, maxZ: number): number[] {
    const out: number[] = [];
    const cell = this.cell;
    const c0 = Math.max(0, Math.ceil((minX - this.minX) / cell - 0.5));
    const c1 = Math.min(this.cols - 1, Math.floor((maxX - this.minX) / cell - 0.5));
    const r0 = Math.max(0, Math.ceil((minZ - this.minZ) / cell - 0.5));
    const r1 = Math.min(this.rows - 1, Math.floor((maxZ - this.minZ) / cell - 0.5));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push(r * this.cols + c);
    return out;
  }

  /** How much of the ground under `cells` (indices) has been cleared, 0 to 1 (the mean of them). */
  shareOf(cells: readonly number[]): number {
    if (!this.data || !cells.length) return 0;
    let sum = 0;
    for (const i of cells) sum += this.cl[i];
    return sum / cells.length;
  }

  forCircle(x: number, z: number, radius: number, fn: (i: number) => void): void {
    const cell = this.cell;
    const c0 = Math.max(0, Math.floor((x - radius - this.minX) / cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + radius - this.minX) / cell));
    const r0 = Math.max(0, Math.floor((z - radius - this.minZ) / cell));
    const r1 = Math.min(this.rows - 1, Math.floor((z + radius - this.minZ) / cell));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const dx = this.minX + (c + 0.5) * cell - x;
        const dz = this.minZ + (r + 0.5) * cell - z;
        if (dx * dx + dz * dz <= radius * radius) fn(r * this.cols + c);
      }
    }
  }
}

/** The engine's load from pushing snow `depth` deep (cover units) at `speed` m/s forward, 0..1. */
export function pushLoad(depth: number, speed: number, p: SnowClearParams = DEFAULT_SNOW_CLEAR_PARAMS): number {
  if (speed < p.minSpeed) return 0;
  return clamp01(clamp01(depth) * p.pushLoad * clamp01(speed / p.fullSpeed));
}

/**
 * The snow packed on the blade's face, 0 (clean) to 1 (the face full), after `dt`: it builds while the blade pushes snow `depth` deep, up to
 * about as much as the snow is deep, and slides off once the blade is up (`raised`).
 */
export function packAfter(
  pack: number, dt: number, { depth = 0, pushing = false, raised = false }: { depth?: number, pushing?: boolean, raised?: boolean }, p: SnowClearParams = DEFAULT_SNOW_CLEAR_PARAMS,
): number {
  if (raised) return Math.max(0, pack - dt / p.shedSeconds);
  if (!pushing || depth <= 0) return pack;
  const most = clamp01(depth * 1.3);
  if (pack >= most) return pack;
  return Math.min(most, pack + (depth * dt) / p.packSeconds);
}
