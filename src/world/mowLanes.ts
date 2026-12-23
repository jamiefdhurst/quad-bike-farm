// The lawn's stripes in lanes (#1401). A lawn is laid in lanes about a deck wide along its length, and each stretch of a lane (a cell long) shows
// the shade of the way most of its cut cells were cut, or nothing where most of it is uncut. So a pass that wavers a little still lays one
// clean stripe, and passes up and back lay alternate ones, as a real mower's do. The cells themselves (mowing.ts) are cut as they always were;
// this only reads them. Pure, no Three.js: the view (mowView.ts) paints what it says into the ground's texture. Tested in tests/mowLanes.test.js.

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
/** A lawn's shape as the lanes read it (mowing.ts's Lawn). */
export interface LaneLawn { rect: Rect; cols: number; rows: number }

export const LANE_WIDTH = 1.2; // metres across a lane: a little over the deck (1 m), so a pass that wanders a third of a lane each side still fills its own
// Stretches either way along a lane that a stretch only half cut looks for one mostly cut the same way. A lane is two or three cells across, so a
// two-cell stretch half cut is either its own pass at the top of a wander (and that pass has cut most of the lane a metre or two along) or the
// next lane's pass clipping its edge cell (and nothing along it is mostly cut): the first shows, the second stays plain.
const HALF_REACH = 6;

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
  declare state: Uint8Array; // each stretch: 0 mostly uncut, 1 half cut, 2 mostly cut
  declare way: Uint8Array; // and the way its cut cells were cut: 0 up the lawn, 1 back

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
    this.state = new Uint8Array(n);
    this.way = new Uint8Array(n);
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
    const { state } = this;
    for (let k = 0; k < state.length; k++) {
      state[k] = cut[k] * 2 > this.cells[k] ? 2 : cut[k] * 2 === this.cells[k] ? 1 : 0;
      this.way[k] = w[k * 2 + 1] > w[k * 2] ? 1 : 0;
    }
    for (let k = 0; k < state.length; k++) {
      this.pale[k] = this.dark[k] = 0;
      if (state[k] === 0 || (state[k] === 1 && !this.#heldAlong(k))) continue; // most of it uncut, or only its edge clipped by the next lane's pass: plain
      const way = this.way[k];
      const shade = s[k * 2 + way] / Math.max(1, n[k * 2 + way]);
      if (way) this.dark[k] = shade;
      else this.pale[k] = shade;
    }
  }

  /** Whether a stretch half cut has one mostly cut the same way within `HALF_REACH` along its lane: its own pass wandering, not the next lane's. */
  #heldAlong(k: number): boolean {
    const segs = this.lanes.segs;
    const row = k - (k % segs);
    const seg = k % segs;
    for (let d = -HALF_REACH; d <= HALF_REACH; d++) {
      const j = seg + d;
      if (j >= 0 && j < segs && this.state[row + j] === 2 && this.way[row + j] === this.way[k]) return true;
    }
    return false;
  }
}
