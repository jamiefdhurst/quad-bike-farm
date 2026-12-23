// The lawn's stripes in lanes (#1401). A lawn is laid in lanes about a deck wide along its length, and each stretch of a lane (a cell long) shows
// the shade of the way most of its cut cells were cut, or nothing where most of it is uncut. So a pass that wavers a little still lays one
// clean stripe, and passes up and back lay alternate ones, as a real mower's do. The cells themselves (mowing.ts) are cut as they always were;
// this only reads them. Pure, no Three.js: the view (mowView.ts) paints what it says into the ground's texture. Tested in tests/mowLanes.test.js.

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
/** A lawn's shape as the lanes read it (mowing.ts's Lawn). */
export interface LaneLawn { rect: Rect; cols: number; rows: number }

export const LANE_WIDTH = 1.2; // metres across a lane: a little over the deck (1 m), so a pass that wanders a third of a lane each side still fills its own

/** How a lawn's cells fall into lanes: which lane and which stretch along it each cell is in, and how near the lane's middle. */
export interface Lanes {
  alongX: boolean; // the lanes run along x (the lawn is longer that way), else along z
  count: number; // lanes across the lawn, 1.2 m each from its edge, the last taking what is left
  segs: number; // stretches along a lane: one a cell
  lane: Int16Array; // each cell's lane
  seg: Int16Array; // and its stretch along it
  weight: Float32Array; // 1 at the lane's middle, less towards its edges: a neighbour's pass clipping an edge cell never outweighs the lane's own
  width: number;
}

/** The lane `across` metres from the lawn's edge falls in. */
export const laneAt = (lanes: Pick<Lanes, 'count' | 'width'>, across: number): number => Math.min(lanes.count - 1, Math.max(0, Math.floor(across / lanes.width)));

export function laneLayout(lawn: LaneLawn, cell: number, width = LANE_WIDTH): Lanes {
  const { rect, cols, rows } = lawn;
  const alongX = rect.maxX - rect.minX >= rect.maxZ - rect.minZ;
  const across = alongX ? rect.maxZ - rect.minZ : rect.maxX - rect.minX;
  const count = Math.max(1, Math.round(across / width));
  const out: Lanes = { alongX, count, segs: alongX ? cols : rows, lane: new Int16Array(cols * rows), seg: new Int16Array(cols * rows), weight: new Float32Array(cols * rows), width };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const a = ((alongX ? r : c) + 0.5) * cell;
      const k = laneAt(out, a);
      const mid = (k * width + (k === count - 1 ? across : (k + 1) * width)) / 2;
      out.lane[i] = k;
      out.seg[i] = alongX ? c : r;
      out.weight[i] = Math.max(0.1, 1 - Math.abs(a - mid) / width);
    }
  }
  return out;
}

/** Each stretch of each lane's shade: `pale` (cut going up the lawn) and `dark` (coming back), 0..1 how strongly, at `lane * segs + seg`. */
export class LaneShades {
  declare lanes: Lanes;
  declare pale: Float32Array;
  declare dark: Float32Array;
  declare cells: Uint8Array; // cells in each stretch
  declare cut: Uint8Array; // and how many of them show a stripe
  declare w: Float32Array; // each way's weight (pale then dark)
  declare s: Float32Array; // each way's summed strength
  declare n: Uint8Array; // and how many cells

  constructor(lawn: LaneLawn, cell: number, width = LANE_WIDTH) {
    this.lanes = laneLayout(lawn, cell, width);
    const n = this.lanes.count * this.lanes.segs;
    this.pale = new Float32Array(n);
    this.dark = new Float32Array(n);
    this.cells = new Uint8Array(n);
    this.cut = new Uint8Array(n);
    this.w = new Float32Array(n * 2);
    this.s = new Float32Array(n * 2);
    this.n = new Uint8Array(n * 2);
    for (let i = 0; i < lawn.cols * lawn.rows; i++) this.cells[this.lanes.lane[i] * this.lanes.segs + this.lanes.seg[i]]++;
  }

  /** Works the shades out again from the cells' directions (`lawn.dir`, 1 or 2) and `strength(i)`, how strongly cell i's stripe shows (0 uncut). */
  update(lawn: { dir: Uint8Array }, strength: (i: number) => number): void {
    const { lanes, cut, w, s, n } = this;
    cut.fill(0);
    w.fill(0);
    s.fill(0);
    n.fill(0);
    for (let i = 0; i < lawn.dir.length; i++) {
      const a = strength(i);
      if (a <= 0) continue;
      const k = lanes.lane[i] * lanes.segs + lanes.seg[i];
      const way = k * 2 + (lawn.dir[i] === 2 ? 1 : 0);
      cut[k]++;
      w[way] += lanes.weight[i] * a;
      s[way] += a;
      n[way]++;
    }
    for (let k = 0; k < this.pale.length; k++) {
      this.pale[k] = this.dark[k] = 0;
      if (cut[k] * 2 < this.cells[k]) continue; // most of it uncut: plain
      const way = w[k * 2 + 1] > w[k * 2] ? 1 : 0;
      const shade = s[k * 2 + way] / Math.max(1, n[k * 2 + way]);
      if (way) this.dark[k] = shade;
      else this.pale[k] = shade;
    }
  }
}
