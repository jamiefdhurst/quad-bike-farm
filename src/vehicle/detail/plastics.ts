import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { cabMats, mesh } from './parts.ts';
import { type Vec3 } from './moulded.ts';
import { type Kit } from '../../world/kits/catalogue.ts';

// Moulded plastic measured off photos (#2331): a mudguard, a nose, a side cover or a seat as a net of measured points, with a smooth skin
// drawn through every one of them, so the numbers in a body's file are the shape itself. A net is rows of points, every row as long as the
// next; where a moulding has a crisp edge its row or column is named `sharp`, and the skin turns there and nowhere else. The plastic has a
// thickness: its free edges turn under by it (`turnedEdge`), which is what you see of it from outside. Nothing here knows which quad it is.

export type Net = readonly (readonly Vec3[])[];

export interface SkinOpts {
  /** Steps between one measured row and the next, and between one column and the next. */
  along?: number;
  across?: number;
  /** Rows and columns the skin turns sharply at. */
  sharpRows?: readonly number[];
  sharpCols?: readonly number[];
}

const lerp = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** `n` columns from `a` to `b`, standing `crown` metres proud of the straight line at the middle, along `up`. */
export function acrossRow(a: Vec3, b: Vec3, n: number, crown = 0, up: Vec3 = [0, 1, 0]): Vec3[] {
  return Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1);
    const p = lerp(a, b, k);
    const c = crown * 4 * k * (1 - k);
    return [p[0] + up[0] * c, p[1] + up[1] * c, p[2] + up[2] * c];
  });
}

/** A smooth line through every one of `points`, `steps` to each gap, turning sharply at the points numbered in `sharp`. */
export function fairLine(points: readonly Vec3[], steps: number, sharp: readonly number[] = []): Vec3[] {
  const out: Vec3[] = [points[0]];
  const cuts = [0, ...sharp.filter((i) => i > 0 && i < points.length - 1), points.length - 1];
  for (let c = 0; c + 1 < cuts.length; c++) {
    const run = points.slice(cuts[c], cuts[c + 1] + 1);
    for (let i = 0; i + 1 < run.length; i++) {
      const [p1, p2] = [run[i], run[i + 1]];
      const p0 = run[i - 1] ?? p1;
      const p3 = run[i + 2] ?? p2;
      // Centripetal, so a long gap beside a short one does not throw the line past its points.
      const d1 = Math.hypot(...sub(p2, p1)) ** 0.5;
      const d0 = Math.hypot(...sub(p1, p0)) ** 0.5 || d1;
      const d2 = Math.hypot(...sub(p3, p2)) ** 0.5 || d1;
      const m = (axis: 0 | 1 | 2, start: boolean) => {
        if (d1 < 1e-6) return 0;
        const [a, b, e, f] = start ? [p0, p1, p2, d0] : [p1, p2, p3, d1];
        const g = start ? d1 : d2;
        return d1 * ((b[axis] - a[axis]) / f - (e[axis] - a[axis]) / (f + g) + (e[axis] - b[axis]) / g);
      };
      const ends = ([0, 1, 2] as const).map((axis) => [m(axis, true), m(axis, false)]);
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const [t2, t3] = [t * t, t * t * t];
        const at = (axis: 0 | 1 | 2) =>
          s === steps ? p2[axis] : (2 * t3 - 3 * t2 + 1) * p1[axis] + (t3 - 2 * t2 + t) * ends[axis][0] + (3 * t2 - 2 * t3) * p2[axis] + (t3 - t2) * ends[axis][1];
        out.push([at(0), at(1), at(2)]);
      }
    }
  }
  return out;
}

/** The net drawn finer: smooth through every measured point, first along each row and then from row to row. */
export function fairNet(net: Net, { along = 2, across = 2, sharpRows = [], sharpCols = [] }: SkinOpts = {}): Vec3[][] {
  const rows = net.map((row) => fairLine(row, across, sharpCols));
  const cols = rows[0].map((_, j) => fairLine(rows.map((r) => r[j]), along, sharpRows));
  return cols[0].map((_, i) => cols.map((c) => c[i]));
}

/** The way out of the skin at each point of a fine net: the side its faces look to. */
export function netNormals(net: Net): Vec3[][] {
  return net.map((row, i) =>
    row.map((_, j) => {
      const far = (di: number, dj: number, size: number, at: number) => {
        // Past a point where two or more points of the net lie on each other (a moulding's tip), to the next one that is somewhere else.
        for (let k = 1; k < size; k++) {
          const q = net[Math.min(net.length - 1, Math.max(0, i + di * k))][Math.min(row.length - 1, Math.max(0, j + dj * k))];
          if (Math.hypot(...sub(q, row[j])) > 1e-5 || at + (di + dj) * k <= 0 || at + (di + dj) * k >= size - 1) return q;
        }
        return row[j];
      };
      const v = sub(far(1, 0, net.length, i), far(-1, 0, net.length, i));
      const u = sub(far(0, 1, row.length, j), far(0, -1, row.length, j));
      return unit(cross(v, u));
    }),
  );
}

/** A part of the fine net left out of its skin, for a plate with holes in it to fill: from row and column to row and column. */
export interface NetGap { rows: readonly [number, number]; cols: readonly [number, number] }

/** The skin over a fine net, as triangles. An edge that turns by more than `crease` (radians) stays sharp. */
export function netSkin(net: Net, { crease = 0.6, gap = null, flip = false }: { crease?: number; gap?: NetGap | null; flip?: boolean } = {}): THREE.BufferGeometry {
  const m = net[0].length;
  const idx: number[] = [];
  for (let i = 0; i + 1 < net.length; i++) {
    for (let j = 0; j + 1 < m; j++) {
      if (gap && i >= gap.rows[0] && i < gap.rows[1] && j >= gap.cols[0] && j < gap.cols[1]) continue;
      const [a, b, c, d] = [i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1];
      for (const [p, q, r] of [[a, b, d], [b, c, d]]) {
        const [P, Q, R] = [p, q, r].map((k) => net[Math.floor(k / m)][k % m]);
        if (Math.hypot(...cross(sub(Q, P), sub(R, P))) < 1e-10) continue; // nothing of it: two of its points are one
        idx.push(...(flip ? [p, r, q] : [p, q, r]));
      }
    }
  }
  return creased(net.flat(), idx, crease);
}

function creased(points: readonly Vec3[], idx: readonly number[], crease: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setIndex([...idx]);
  const out = toCreasedNormals(g, crease);
  // On the middle line a half's skin looks straight ahead, so that its mirrored other half is lit as one surface with it.
  const [p, n] = [out.attributes.position, out.attributes.normal];
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) > 1e-6 || Math.abs(n.getX(i)) > 0.5) continue;
    const l = Math.hypot(n.getY(i), n.getZ(i)) || 1;
    n.setXYZ(i, 0, n.getY(i) / l, n.getZ(i) / l);
  }
  return out;
}

export type NetSide = 'first' | 'last' | 'start' | 'end';

/** A free edge of a fine net, as [the edge, the points just in from it, the way out of the skin]: its first or last row, or every row's start or end. */
function edgeOf(net: Net, side: NetSide, from = 0, to = Infinity): { at: Vec3; inside: Vec3; out: Vec3 }[] {
  const n = netNormals(net);
  const last = net.length - 1;
  const m = net[0].length - 1;
  const all = side === 'first' || side === 'last'
    ? net[0].map((_, j) => ({ at: net[side === 'first' ? 0 : last][j], inside: net[side === 'first' ? 1 : last - 1][j], out: n[side === 'first' ? 0 : last][j] }))
    : net.map((row, i) => ({ at: row[side === 'start' ? 0 : m], inside: row[side === 'start' ? 1 : m - 1], out: n[i][side === 'start' ? 0 : m] }));
  return all.slice(from, to === Infinity ? undefined : to + 1);
}

/**
 * The plastic's thickness along one free edge: down through it by `thick`, then a lip `back` metres deep turned in under it. Drawn both sides
 * by the paint, so from outside the edge is solid and from under it the lip shows.
 */
export function turnedEdge(net: Net, side: NetSide, { thick = 0.004, back = 0.012, from = 0, to = Infinity }: { thick?: number; back?: number; from?: number; to?: number } = {}): THREE.BufferGeometry {
  const rows = edgeOf(net, side, from, to).map(({ at, inside, out }): Vec3[] => {
    const inward = unit(sub(inside, at));
    const under: Vec3 = [at[0] - out[0] * thick, at[1] - out[1] * thick, at[2] - out[2] * thick];
    return [at, under, [under[0] + inward[0] * back, under[1] + inward[1] * back, under[2] + inward[2] * back]];
  });
  return netSkin(rows, { crease: 0.6 });
}

/**
 * A bike's panel (#2338): one thin skin with nothing behind it, seen from both sides, so every one of its free edges (`edges`, all four unless told) is
 * turned in by the same `thick`. Draw it in a material with both faces (`bothFaces`). An edge that comes to a point is left out by the caller.
 */
export function thinPanel(net: Net, { edges = ['first', 'last', 'start', 'end'], thick = 0.0028, back = 0.005, crease = 0.6 }: { edges?: readonly NetSide[]; thick?: number; back?: number; crease?: number } = {}): THREE.BufferGeometry {
  return mergeGeometries([netSkin(net, { crease }), ...edges.map((e) => turnedEdge(net, e, { thick, back }))]);
}

/** What shuts the groove beside one free edge to the light: a strip `deep` metres behind the skin, reaching `under` metres back beneath it and `over` past it, behind its neighbour. */
export function behindEdge(net: Net, side: NetSide, { deep = 0.012, under = 0.012, over = 0.018, from = 0, to = Infinity }: { deep?: number; under?: number; over?: number; from?: number; to?: number } = {}): THREE.BufferGeometry {
  return netSkin(edgeOf(net, side, from, to).map(({ at, inside, out }): Vec3[] => {
    const inward = unit(sub(inside, at));
    return [under, -over].map((w): Vec3 => [at[0] - out[0] * deep + inward[0] * w, at[1] - out[1] * deep + inward[1] * w, at[2] - out[2] * deep + inward[2] * w]);
  }));
}

/**
 * A flat-ish plate over the gap left in a fine net, meeting it point for point round its edge, with rounded oblong holes through it: a nose's
 * face round its lamps and grille. Each hole has walls `deep` metres back, and `round` straight pieces to each of its corners (3). `side` is the half the net is of: the plate covers both, mirrored
 * about the middle, where the gap starts at the middle line.
 */
export function gapPlate(net: Net, gap: NetGap, holes: readonly { x: number; y: number; w: number; h: number; r: number; round?: number }[], deep = 0.012): THREE.BufferGeometry {
  const [r0, r1] = gap.rows;
  const [c0, c1] = gap.cols;
  const half: Vec3[] = [];
  for (let j = c0; j <= c1; j++) half.push(net[r0][j]);
  for (let i = r0 + 1; i <= r1; i++) half.push(net[i][c1]);
  for (let j = c1 - 1; j >= c0; j--) half.push(net[r1][j]);
  const other = half.slice(1, -1).reverse().map((p): Vec3 => [-p[0], p[1], p[2]]);
  const rim = [...half, ...other];
  /** How far forward the face is at (x, y): between its top and bottom rows, at that width. */
  const faceZ = (x: number, y: number): number => {
    const ax = Math.abs(x);
    const along = (row: readonly Vec3[]): Vec3 => {
      for (let j = c0; j < c1; j++) if (ax <= row[j + 1][0]) return lerp(row[j], row[j + 1], (ax - row[j][0]) / (row[j + 1][0] - row[j][0] || 1));
      return row[c1];
    };
    const col = Array.from({ length: r1 - r0 + 1 }, (_, i) => along(net[r0 + i]));
    for (let i = 0; i + 1 < col.length; i++) if (y >= col[i + 1][1]) return lerp(col[i], col[i + 1], (y - col[i][1]) / (col[i + 1][1] - col[i][1] || 1))[2];
    return col[col.length - 1][2];
  };
  const outline = (h: { x: number; y: number; w: number; h: number; r: number; round?: number }): Vec3[] => {
    const out: Vec3[] = [];
    const n = h.round ?? 3;
    for (const [sx, sy, q] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
      for (let i = 0; i <= n; i++) {
        const a = ((q + i / n) * Math.PI) / 2;
        const [x, y] = [h.x + sx * (h.w / 2 - h.r) + h.r * Math.cos(a), h.y + sy * (h.h / 2 - h.r) + h.r * Math.sin(a)];
        out.push([x, y, faceZ(x, y)]);
      }
    }
    return out;
  };
  const rings = holes.map(outline);
  const points = [...rim, ...rings.flat()];
  const flat = (r: readonly Vec3[]) => r.map((p) => new THREE.Vector2(p[0], p[1]));
  const idx: number[] = [];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat(rim), rings.map(flat))) {
    const [A, B, C] = [points[a], points[b], points[c]];
    const ahead = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(ahead) > 1e-12) idx.push(...(ahead > 0 ? [a, b, c] : [a, c, b]));
  }
  const walls = rings.map((ring) => {
    const front = [...ring, ring[0]];
    return netSkin([front, front.map((p): Vec3 => [p[0], p[1], p[2] - deep])], { crease: 0.8 });
  });
  return mergeGeometries([creased(points, idx, 0.6), ...walls]);
}

/** A piece and its mirror image about the middle, as one. */
export function bothSides(g: THREE.BufferGeometry): THREE.BufferGeometry {
  return mergeGeometries([g, otherSide(g)]);
}

/** The mirror image of a left-hand piece, for the right. */
export function otherSide(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g.clone();
  for (const name of ['position', 'normal']) {
    const a = o.attributes[name];
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
    for (let i = 0; i < a.count; i += 3) { // turned over, so its faces still look out
      const [x, y, z] = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x, y, z);
    }
  }
  return o;
}

/** A fine net's skin in two pieces, split down one of its columns, both lit as the one surface they are. */
export function splitSkin(net: Net, col: number, opts?: Parameters<typeof netSkin>[1]): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const m = net[0].length - 1;
  const whole = netSkin(net, opts);
  return [cutSkin(whole, (cell) => cell % m < col), cutSkin(whole, (cell) => cell % m >= col)];
}

/** The part of a skin over the cells `keep` picks, counted row by row (two triangles to each, so of a net with none left out). */
function cutSkin(whole: THREE.BufferGeometry, keep: (cell: number) => boolean): THREE.BufferGeometry {
  const { position, normal } = whole.attributes;
  const [p, n]: [number[], number[]] = [[], []];
  for (let v = 0; v < position.count; v++) {
    if (!keep(Math.floor(v / 6))) continue;
    p.push(position.getX(v), position.getY(v), position.getZ(v));
    n.push(normal.getX(v), normal.getY(v), normal.getZ(v));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}

/** Some of a net's columns. */
export const netColumns = (net: Net, from: number, to?: number): Net => net.map((row) => row.slice(from, to));
/** A left-hand piece for the side asked for (1 the left, -1 the right). */
export const forSide = (g: THREE.BufferGeometry, side: number): THREE.BufferGeometry => (side > 0 ? g : otherSide(g));

/** What you see up inside an arch behind a mudguard's foot: the black inner side of the rows `inFoot` picks by their lips, 6 mm in from the paint. */
export function footLining(net: Net, inFoot: (z: number) => boolean): THREE.BufferGeometry {
  const outer = netColumns(net, Math.max(0, net[0].findIndex((_, j) => net.some((row) => row[j][0] > 0.25)) - 1)); // from the inner wall out
  const n = netNormals(outer);
  const every = (i: number, last: number) => i % 2 === 0 || i === last;
  const rows = outer.map((row, i) => row.map((p, j): Vec3 => [p[0] - n[i][j][0] * 0.006, p[1] - n[i][j][1] * 0.006, p[2] - n[i][j][2] * 0.006]).filter((_, j) => every(j, row.length - 1)));
  const feet = outer.flatMap((row, i) => (inFoot(row[row.length - 1][2]) ? [i] : []));
  return netSkin(rows.filter((_, i) => feet.includes(i) && every(i - feet[0], feet[feet.length - 1] - feet[0])), { flip: true });
}

/** Part of a seat's cover, closed underneath (no lower than `low` in the middle), cut across at one of its measured rows (`split`, from the back): the part ahead of it, or (`back`) the part behind it. */
export function seatPart(seat: Net, split: number, low: number, back: boolean): THREE.BufferGeometry {
  const edge = seat[0].length - 1;
  const under = seat.map((row): Vec3[] => [...row, [row[edge][0] - 0.02, row[edge][1] - 0.004, row[edge][2]], [0, Math.max(low, row[edge][1] - 0.010), row[edge][2]]]);
  const fine = fairNet(under, { along: 2, across: 2, sharpCols: [edge, edge + 1] });
  const net = back ? fine.slice(0, split * 2 + 1) : fine.slice(split * 2);
  // Cut from the whole cover's skin, so both parts are lit as the one surface they are.
  const cells = split * 2 * (fine[0].length - 1);
  const skin = cutSkin(netSkin(fine), (cell) => cell < cells === back);
  const cap = (row: readonly Vec3[], flip: boolean) => {
    const mid: Vec3 = [0, (row[0][1] + row[row.length - 1][1]) / 2, row[0][2]];
    return netSkin([row, row.map(() => mid)], { flip });
  };
  return bothSides(mergeGeometries([skin, cap(net[0], true), cap(net[net.length - 1], false)]));
}

const twoFaced = new WeakMap<THREE.Material, THREE.Material>();
/** `mat` drawn on both its faces, for a thin moulding you can see the inside of: one for each material, whoever asks. */
export function bothFaces(mat: THREE.Material): THREE.Material {
  let two = twoFaced.get(mat);
  if (!two) {
    two = mat.clone();
    two.side = THREE.DoubleSide;
    twoFaced.set(mat, two);
  }
  return two;
}

/** What the moulded plastics kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Moulded plastics',
  about: 'A quad\'s mudguards, nose, covers and seat drawn through points measured off photos, with a thickness at their edges',
  helpers: {
    acrossRow: 'a row of a net between two measured points, crowned',
    fairLine: 'a smooth line through measured points, sharp where it is told to be',
    fairNet: 'the net drawn finer, smooth through every measured point',
    netNormals: 'the way out of the skin at each point of a net',
    bothSides: 'a left-hand piece and its mirror image as one',
    otherSide: 'a left-hand piece\'s mirror image, for the right',
    splitSkin: 'a skin in two pieces split down a column, lit as one surface',
    netColumns: 'some of a net\'s columns',
    forSide: 'a left-hand piece, or its mirror image for the right',
    footLining: 'the black inner side of a mudguard\'s foot, up inside its arch',
    seatPart: 'the front or the back part of a seat\'s cover, closed underneath',
    behindEdge: 'a strip in the dark behind a groove between two mouldings, so no light comes through it',
    bothFaces: 'a material drawn on both its faces, for a moulding you can see the inside of',
  },
  pieces: [
    {
      name: 'netSkin', about: 'The skin over a net of points, crisp where it turns hard', takes: 'net, { crease, gap, flip }',
      sample: () => mesh(netSkin(fairNet(SAMPLE)), cabMats().plastic),
    },
    {
      name: 'turnedEdge', about: 'The plastic\'s thickness along a free edge, with the lip turned in under it', takes: 'net, side, { thick, back, from, to }',
      sample: () => mesh(turnedEdge(fairNet(SAMPLE), 'last'), cabMats().plastic),
    },
    {
      name: 'thinPanel', about: 'A bike\'s thin panel, seen from both sides, all its edges turned in by one thickness', takes: 'net, { edges, thick, back, crease }',
      sample: () => mesh(thinPanel(fairNet(SAMPLE)), bothFaces(cabMats().plastic)),
    },
    {
      name: 'gapPlate', about: 'A plate over a gap in a net, with holes through it for lamps and a grille', takes: 'net, gap, holes, deep',
      sample: () => mesh(gapPlate(FACE, { rows: [0, 1], cols: [0, 1] }, [{ x: 0, y: 0.05, w: 0.1, h: 0.04, r: 0.006 }]), cabMats().plastic),
    },
  ],
};

const SAMPLE: Net = [[[0, 0.1, 0], [0.1, 0.1, 0], [0.2, 0.06, 0]], [[0, 0.12, 0.15], [0.1, 0.12, 0.15], [0.2, 0.08, 0.15]], [[0, 0.02, 0.24], [0.1, 0.02, 0.24], [0.18, 0, 0.22]]];
const FACE: Net = [[[0, 0.1, 0], [0.15, 0.1, 0]], [[0, 0, 0], [0.15, 0, 0]]];
