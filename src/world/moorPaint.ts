// The Moor's ground painting (#713): heather's older and younger stands in browns and olives, bracken's litter, the flushes' sphagnum and dark
// pools, the cut face and bare floor of each peat bank, the sheep tracks worn pale through the heather, the stream's dark bed and the spring. Painted a tile at a
// time like the rest (groundTexture.js `paintGround`, which calls `paintMoor`), over the grass, west of Back Lane only: the verge and the farm's side are left
// as they were. The plants over it are moorProps.ts; where each stand is comes from moor.js, so the paint and the plants agree.

import { context2d } from '../core/pageElement.ts';
import { headBed } from './streamHead.ts';
import { createMoor, laneEdgeAt, type Moor, type MoorLayout } from './moor.ts';
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };
/** What the Moor's painter reads of groundTexture.ts's paint context (its own, so the two files don't import each other). */
export interface MoorPaintContext {
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  win: Rect;
  s: number;
  fine: boolean;
  toPx: (x: number, z: number) => [number, number];
  inWin(x: number, z: number, m?: number): boolean;
  over(r: Rect, m?: number): boolean;
  due(n?: number): boolean;
}

type Rgb = number[];
/** What the moor's painting reads of the layout. */
export interface MoorPaintLayout {
  moor?: MoorLayout | null;
  roads?: Array<{ id: string; points: number[][] }> | null;
  hill?: { stream?: { z: number; wander: number; west?: { minX: number } | null } | null } | null;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
const rgba = (c: Rgb, a = 1): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// The ground under the heather, the brown shade at the foot of the plants (#2210). Redder and bluer for its green than the grass, the litter and the moss, as the ground's shader tells
// the stands by it (`STAND_TOLD`, moorCover.ts) and shows them in the day's colour past where the plants are drawn (terrain.ts `MoorPatch`): `tests/moorPaint.test.js` holds each to it.
const HEATHER_OLD = [70, 51, 43];
const HEATHER_YOUNG = [92, 71, 57];
const MOOR_GRASS = [140, 134, 84];
const BRACKEN_LITTER = [118, 84, 50];
const SPHAGNUM = [124, 115, 60]; // a dull yellow-green, as it is most of the year
const SPHAGNUM_DARK = [72, 68, 42];
const PEAT = [43, 32, 22];

/** The paints the ground's shader tells apart. */
export const MOOR_INKS = { heather: [HEATHER_OLD, HEATHER_YOUNG], others: [MOOR_GRASS, BRACKEN_LITTER, SPHAGNUM, SPHAGNUM_DARK] };

const cache = new WeakMap<MoorLayout, Moor>();
const moorOf = (M: MoorLayout): Moor => {
  const had = cache.get(M);
  if (had) return had;
  const made = createMoor(M);
  cache.set(M, made);
  return made;
};

export { laneEdgeAt };

/** The moor's ground in cells over a window: how many, the first one's place in the farm's own run of them, and each one's colour times how much it shows, and how much it shows (0 to 1). */
export interface CellGrid { cell: number; i0: number; j0: number; nx: number; nz: number; cells: Float32Array }

/** The cells over `r` with two more all round, which the blend at its edges reads (#2206). They are counted from the farm's middle, so a cell is the same in whichever window it is asked for. */
export function cellGrid(r: Rect, cell: number): CellGrid {
  const [i0, j0] = [Math.floor(r.minX / cell) - 2, Math.floor(r.minZ / cell) - 2];
  const [nx, nz] = [Math.ceil(r.maxX / cell) + 2 - i0, Math.ceil(r.maxZ / cell) + 2 - j0].map((n) => Math.max(0, n));
  return { cell, i0, j0, nx, nz, cells: new Float32Array(nx * nz * 4) };
}

/** Texels to a cell, each way: what the canvas's own smoothing between them leaves no step in. */
const PER_CELL = 4;
/** How much of each of four cells in a row a texel has, for each place a texel can have across a cell: a cubic B-spline, so no cell's edge shows in the colour or in how fast it changes. */
const BLEND = Array.from({ length: PER_CELL }, (_, k) => {
  const t = ((k + 0.5) / PER_CELL + 0.5) % 1; // on from the last cell's middle
  return [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6];
});

/**
 * The cells run into one another (#2206), where each was a hard square: a picture of them `PER_CELL` texels to a cell, over all but the outermost cell and a half each way, its
 * corner at (x, z) and its texels `step` m. A stand keeps its own colour and its place; only its edge, a cell or so wide, is a run of the colours between. What a texel is
 * depends only on the cells round it, so the pictures of two windows agree wherever both have it and no seam shows between tiles.
 */
export function blendCells({ cell, i0, j0, nx, nz, cells }: CellGrid): { data: Uint8ClampedArray, w: number, h: number, x: number, z: number, step: number } {
  const half = PER_CELL / 2;
  const [w, h] = [(nx - 3) * PER_CELL, (nz - 3) * PER_CELL];
  const rows = new Float32Array(w * nz * 4); // blended along x
  for (let j = 0; j < nz; j++) {
    for (let u = 0; u < w; u++) {
      const [a, b, c, d] = BLEND[(u + half) % PER_CELL];
      const from = (j * nx + Math.floor(u / PER_CELL)) * 4;
      const to = (j * w + u) * 4;
      for (let k = 0; k < 4; k++) rows[to + k] = cells[from + k] * a + cells[from + 4 + k] * b + cells[from + 8 + k] * c + cells[from + 12 + k] * d;
    }
  }
  const data = new Uint8ClampedArray(w * h * 4);
  const line = w * 4;
  for (let v = 0; v < h; v++) {
    const [a, b, c, d] = BLEND[(v + half) % PER_CELL];
    const from = Math.floor(v / PER_CELL) * line;
    for (let u = 0; u < w; u++) {
      const p = from + u * 4;
      const at = (row: number): number => rows[p + row] * a + rows[p + row + line] * b + rows[p + row + line * 2] * c + rows[p + row + line * 3] * d;
      const alpha = at(3);
      if (alpha <= 0) continue;
      const to = (v * w + u) * 4;
      for (let k = 0; k < 3; k++) data[to + k] = at(k) / alpha;
      data[to + 3] = alpha * 255;
    }
  }
  return { data, w, h, x: (i0 + 1.5) * cell, z: (j0 + 1.5) * cell, step: cell / PER_CELL };
}

/** How far east the Moor is painted at z: to the verge of Back Lane's west side. The ground's shader stops at the same line. */
export function paintedEast(layout: MoorPaintLayout): (z: number) => number {
  const M = layout.moor;
  if (!M) throw new TypeError('paintedEast: the layout has no moor');
  const lane = layout.roads?.find((r) => r.id === 'backLane');
  const lanePts = lane ? lane.points.filter((p) => p[1] <= M.bounds.maxZ && p[1] >= M.bounds.minZ - 30) : [];
  return (z) => (lanePts.length > 1 ? laneEdgeAt(lanePts, z) - 2.2 : M.bounds.maxX);
}

/** Paints the moor into the window of `c` (groundTexture.js's paintContext), as a generator that pauses now and then. */
export function* paintMoor(c: MoorPaintContext, layout: MoorPaintLayout): Generator<undefined, void, unknown> {
  const M = layout.moor;
  if (!M) throw new TypeError('paintMoor: the layout has no moor'); // (reading its bounds threw)
  if (!c.over(M.bounds, 16)) return;
  const { ctx, s } = c;
  const moor = moorOf(M);
  if (!layout.roads) throw new TypeError('paintMoor: the layout has no roads');
  const edge = paintedEast(layout);
  const b = M.bounds;
  const cell = c.fine ? 1.5 : 6;

  // The ground itself, in cells run into one another: the stands of heather and the grass between, the bracken's litter, the wet. Fades out towards the lane's verge.
  const x0 = Math.max(b.minX - 14, c.win.minX - cell); // out to the ridge wall, which stands a few metres beyond the common's plan edge
  const x1 = Math.min(b.maxX, c.win.maxX + cell);
  const z0 = Math.max(b.minZ, c.win.minZ - cell);
  const z1 = Math.min(b.maxZ + 6, c.win.maxZ + cell); // (where it has faded out)
  const grid = cellGrid({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }, cell);
  for (let j = 0; j < grid.nz; j++) {
    const cz = (grid.j0 + j + 0.5) * cell;
    const east = edge(cz);
    for (let i = 0; i < grid.nx; i++) {
      const cx = (grid.i0 + i + 0.5) * cell;
      const fade = smooth(b.minX - 15, b.minX - 6, cx) * smooth(east, east - 14, cx) * smooth(b.minZ, b.minZ + 14, cz) * smooth(b.maxZ + 6, b.maxZ - 12, cz);
      if (fade <= 0.02) continue;
      const heather = moor.heatherAt(cx, cz);
      const age = moor.heatherAge(cx, cz);
      let col = mix(MOOR_GRASS, mix(HEATHER_YOUNG, HEATHER_OLD, age), Math.min(1, heather * 1.4));
      col = mix(col, BRACKEN_LITTER, moor.brackenAt(cx, cz) * 0.8);
      // The flushes: dull moss and wet dark floor mottled through one another, in from a ragged edge (#2210).
      const wet = smooth(0.2, 0.62, moor.wetAt(cx, cz) + (moor.patch(cx, cz, 3.5, 13) - 0.5) * 0.75);
      if (wet > 0) col = mix(col, mix(SPHAGNUM, SPHAGNUM_DARK, smooth(0.35, 0.75, moor.patch(cx, cz, 3, 17))), wet * 0.9);
      const lump = moor.patch(cx, cz, 5, 29) * 0.6 + moor.patch(cx, cz, 1.7, 31) * 0.4;
      const at = (j * grid.nx + i) * 4;
      const alpha = 0.94 * fade;
      for (let k = 0; k < 3; k++) grid.cells[at + k] = Math.round(col[k] * (0.84 + lump * 0.32)) * alpha;
      grid.cells[at + 3] = alpha;
      if (c.due()) yield;
    }
  }
  if (grid.nx > 3 && grid.nz > 3) {
    const soft = blendCells(grid);
    yield;
    const cv = document.createElement('canvas'); // only to lay the blend on the ground's own canvas, and dropped
    cv.width = soft.w;
    cv.height = soft.h;
    const g = context2d(cv, "the moor's ground");
    const img = g.createImageData(soft.w, soft.h);
    img.data.set(soft.data);
    g.putImageData(img, 0, 0);
    const [px, pz] = c.toPx(soft.x, soft.z);
    const was = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(cv, px, pz, soft.w * soft.step * s, soft.h * soft.step * s);
    ctx.imageSmoothingEnabled = was;
  }
  yield;

  /** A soft patch with a ragged edge (#2210): the same wandering outline laid again and again, smaller each time, so it thickens to its middle and has no line round it. */
  const patch = (x: number, z: number, rx: number, rz: number, colour: Rgb, alpha: number): void => {
    if (!c.inWin(x, z, Math.max(rx, rz) * 1.4 + 1)) return;
    const [LAYERS, POINTS] = [7, 22];
    ctx.fillStyle = rgba(colour, 1 - (1 - alpha) ** (1 / LAYERS));
    for (let l = 1; l <= LAYERS; l++) {
      ctx.beginPath();
      for (let k = 0; k < POINTS; k++) {
        const a = (k / POINTS) * Math.PI * 2;
        const [ux, uz] = [Math.cos(a), Math.sin(a)];
        const out = (0.25 + 0.75 * (l / LAYERS)) * (0.62 + 0.76 * moor.patch(x + ux * (3 + l * 0.15), z + uz * (3 + l * 0.15), 1.3, 41));
        const [px, pz] = c.toPx(x + ux * rx * out, z + uz * rz * out);
        if (k) ctx.lineTo(px, pz);
        else ctx.moveTo(px, pz);
      }
      ctx.fill();
    }
  };

  // In the flushes, up close: brighter cushions of the moss and small dark pools, where they have always been.
  if (c.fine) {
    M.flushes.forEach((f, i) => {
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2 + i;
        const d = 0.25 + 0.5 * moor.patch(f.x + k, f.z + i, 3, 7);
        patch(f.x + Math.cos(a) * f.rx * d, f.z + Math.sin(a) * f.rz * d, 0.9 + 1.3 * moor.patch(f.x - k, f.z, 2, 3), 0.7 + 0.9 * moor.patch(f.x, f.z - k, 2, 5), k % 3 ? [136, 134, 70] : [40, 40, 28], k % 3 ? 0.4 : 0.6);
      }
    });
  }
  yield;

  // The sheep tracks: pale worn lines.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const line of M.tracks) {
    if (!line.some((p) => c.inWin(p[0], p[1], 12))) continue;
    ctx.beginPath();
    line.forEach((p, i) => {
      const [px, pz] = c.toPx(p[0], p[1]);
      if (i) ctx.lineTo(px, pz);
      else ctx.moveTo(px, pz);
    });
    ctx.strokeStyle = rgba([150, 130, 96], 0.55);
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();
    ctx.strokeStyle = rgba([172, 152, 112], 0.45);
    ctx.lineWidth = 0.45 * s;
    ctx.stroke();
  }

  // The peat banks: bare dark floor along the cut and its face, a paler lip.
  for (const p of M.peat) {
    const len = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
    const nx = (p.b[1] - p.a[1]) / len;
    const nz = -(p.b[0] - p.a[0]) / len;
    for (const [off, w, col, alpha] of [[-2, 6.5, PEAT, 0.9], [0, 3.4, [24, 17, 12], 1], [1.7, 0.7, [118, 96, 66], 0.6]] satisfies Array<[number, number, Rgb, number]>) {
      if (!c.over({ minX: Math.min(p.a[0], p.b[0]) - 6, maxX: Math.max(p.a[0], p.b[0]) + 6, minZ: Math.min(p.a[1], p.b[1]) - 6, maxZ: Math.max(p.a[1], p.b[1]) + 6 })) continue;
      const [ax, az] = c.toPx(p.a[0] + nx * off, p.a[1] + nz * off);
      const [bx, bz] = c.toPx(p.b[0] + nx * off, p.b[1] + nz * off);
      ctx.strokeStyle = rgba(col, alpha);
      ctx.lineWidth = w * s;
      ctx.beginPath();
      ctx.moveTo(ax, az);
      ctx.lineTo(bx, bz);
      ctx.stroke();
    }
  }

  // The stream's dark bed from the spring east to the lane, and the spring's wet green round it.
  const stream = layout.hill?.stream;
  if (stream?.west) {
    const west = stream.west.minX;
    const zAt = (x: number): number => stream.z + stream.wander * Math.sin(x * 0.05 + 1.1);
    if (c.over({ minX: west - 4, maxX: M.bounds.maxX, minZ: stream.z - 8, maxZ: stream.z + 8 })) {
      for (const [w, col, alpha] of [[4.6, [82, 74, 46], 0.5], [3.0, [44, 40, 30], 0.75], [1.5, [30, 28, 24], 0.8]] satisfies Array<[number, Rgb, number]>) {
        // A shape, not a line of one width: narrow where the stream rises from the spring (streamHead.ts).
        const xs: number[] = [];
        const end = M.bounds.maxX + w / 2;
        for (let x = west + 2 * Math.max(0, Math.floor((c.win.minX - 4 - west) / 2)); x < Math.min(end, c.win.maxX + 6); x += 2) xs.push(x);
        if (c.win.maxX + 6 > end) xs.push(end);
        ctx.fillStyle = rgba(col, alpha);
        ctx.beginPath();
        for (const side of [-1, 1]) {
          for (const x of side < 0 ? xs : xs.slice().reverse()) {
            const [px, pz] = c.toPx(x, zAt(x) + side * (w / 2) * headBed(x - west));
            if (side < 0 && x === xs[0]) ctx.moveTo(px, pz);
            else ctx.lineTo(px, pz);
          }
        }
        ctx.fill();
      }
    }
  }
  patch(M.spring.at[0], M.spring.at[1], 3.4, 2.9, SPHAGNUM, 0.8);
  patch(M.spring.at[0], M.spring.at[1], 1.5, 1.25, [34, 36, 26], 0.9);
  yield;
}
