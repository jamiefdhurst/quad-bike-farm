// Cuts a car's panels out of its skin (carSkin.ts, #2311). A panel is a loop of lines lying on the skin, filled with triangles whose points are on
// it too, lit by the skin's own curve: two panels that share a line meet along it exactly, and where they are one piece of steel you can't see the
// join. Where they are not (a door in its opening) each stands back from the line by its `gap` with its edge turned in, for a shut line the same
// width all the way along. Trim, rubbers and mouldings are swept along the same lines.

import * as THREE from 'three';
import type { Point, Skin } from './carSkin.ts';

export type { Point } from './carSkin.ts';
type Vec = readonly number[];

/** Part of a panel's edge: a line on the skin and how far the panel stops short of it (0 where it is one piece with its neighbour). */
export interface Edge { line: readonly Point[]; gap?: number }

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Point => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const move = (p: Vec, d: Vec, t: number): Point => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
const far = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Lines on the skin -----------------------------------------------------------------------

/**
 * A line's points no more than `step` apart, by straight pieces, or `curve` through them all. `closed` joins the last to the first; `middle` says an
 * end at x 0 is the middle of a line that carries on the same down the other side, so it crosses there without a kink.
 */
export function spaced(points: readonly Vec[], { curve = false, closed = false, step = curve ? 0.04 : 0.06, middle = false }: { step?: number; curve?: boolean; closed?: boolean; middle?: boolean } = {}): Point[] {
  const n = points.length;
  const over = (p: Vec): Vec => [-p[0], ...p.slice(1)];
  const at = (i: number) => {
    if (closed) return points[(i + n) % n];
    if (middle && i < 0 && points[0][0] === 0) return over(points[1]);
    if (middle && i >= n && points[n - 1][0] === 0) return over(points[n - 2]);
    return points[Math.max(0, Math.min(n - 1, i))];
  };
  const out: Point[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const k = Math.max(1, Math.ceil(far(b, c) / step));
    const len = far(b, c) || 1;
    const m1 = [0, 1, 2].map((j) => ((c[j] - a[j]) / (far(a, b) + len || 1)) * len);
    const m2 = [0, 1, 2].map((j) => ((d[j] - b[j]) / (len + far(c, d) || 1)) * len);
    for (let s = 0; s < k; s++) {
      const t = s / k;
      const [h0, h1, h2, h3] = [2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, 3 * t * t - 2 * t ** 3, t ** 3 - t * t];
      const p = (j: number) => (curve ? h0 * b[j] + h1 * m1[j] + h2 * c[j] + h3 * m2[j] : b[j] + (c[j] - b[j]) * t);
      out.push([p(0), p(1), p(2)]);
    }
  }
  if (!closed) out.push([at(n - 1)[0], at(n - 1)[1], at(n - 1)[2]]);
  return out;
}

/** A closed loop with each corner rounded off by up to `r`. */
export function roundLoop(points: readonly Vec[], r: number, steps = 5): Point[] {
  const out: Point[] = [];
  points.forEach((p, i) => {
    const a = points[(i + points.length - 1) % points.length];
    const b = points[(i + 1) % points.length];
    const from = move(p, unit([a[0] - p[0], a[1] - p[1], a[2] - p[2]]), Math.min(r, far(a, p) * 0.45));
    const to = move(p, unit([b[0] - p[0], b[1] - p[1], b[2] - p[2]]), Math.min(r, far(b, p) * 0.45));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const at = (j: number) => (1 - t) ** 2 * from[j] + 2 * t * (1 - t) * p[j] + t * t * to[j];
      out.push([at(0), at(1), at(2)]);
    }
  });
  return out;
}

/** Points seen square on from a side (z, y), the front or the back (x, y) or above (x, z), put on the skin's left half. */
export function onSkin(skin: Skin, from: 'side' | 'front' | 'rear' | 'top', points: readonly (readonly [number, number])[]): Point[] {
  return points.map(([a, b]) => {
    if (from === 'side') return skin.onto([skin.side(b, a), b, a], [1, 0, 0]);
    if (from === 'top') return skin.onto([a, skin.top(a, b), b], [0, 1, 0]);
    const end = from === 'front' ? 1 : -1;
    return skin.onto([a, b, skin.end(a, b, end)], [0, 0, end]);
  });
}

/** The skin's outline at one height, from the side round to the end: `turn` runs from 0 (square out to the left) to 1 (dead ahead or behind). */
export function around(skin: Skin, y: number, z: number, turns: readonly number[]): Point[] {
  return turns.map((t) => {
    const a = (t * Math.PI) / 2;
    return skin.onto([0, y, z], [Math.cos(a), 0, Math.sin(a) * Math.sign(z)]);
  });
}

/** The same points on the other side of the car, in the other order, so a line drawn on the left carries on down the right. */
export const across = (line: readonly Point[]): Point[] => line.map(([x, y, z]): Point => [-x, y, z]).reverse();

// Filling a loop --------------------------------------------------------------------------

type Flat = [number, number];

const inLoop = (p: Flat, loop: readonly Flat[]) => {
  let is = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[i], loop[j]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) is = !is;
  }
  return is;
};

const toLoop = (p: Flat, loop: readonly Flat[]) => {
  let best = Infinity;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[j], loop[i]];
    const d: Flat = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1)));
    best = Math.min(best, Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t));
  }
  return best;
};

/** Delaunay triangles over points (Bowyer and Watson's: each point in turn, the triangles whose circles hold it re-cut to it). */
function delaunay(points: readonly Flat[]): number[][] {
  const n = points.length;
  const all: Flat[] = [...points, [-50, -50], [50, -50], [0, 80]];
  const circle = (a: number, b: number, c: number) => {
    const [ax, ay] = all[a];
    const [bx, by] = [all[b][0] - ax, all[b][1] - ay];
    const [cx, cy] = [all[c][0] - ax, all[c][1] - ay];
    const d = 2 * (bx * cy - by * cx) || 1e-18;
    const ux = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d;
    const uy = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d;
    return { t: [a, b, c], x: ax + ux, y: ay + uy, r: ux * ux + uy * uy };
  };
  let tris = [circle(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [x, y] = all[i];
    const rim = new Map<number, [number, number]>();
    tris = tris.filter((q) => {
      if ((x - q.x) ** 2 + (y - q.y) ** 2 >= q.r - 1e-12) return true;
      for (let k = 0; k < 3; k++) {
        const [a, b] = [q.t[k], q.t[(k + 1) % 3]];
        const key = Math.min(a, b) * 100000 + Math.max(a, b);
        if (rim.has(key)) rim.delete(key);
        else rim.set(key, [a, b]);
      }
      return false;
    });
    for (const [a, b] of rim.values()) tris.push(circle(a, b, i));
  }
  return tris.map((q) => q.t).filter((t) => t.every((k) => k < n));
}

/**
 * Turns the triangles' shared sides to run with the skin. Two triangles side by side can be split either way, and the light over them is only as good
 * as the split: across a rounded corner it comes out in teeth, along it in one clean streak. So each side is swapped for the other one wherever the
 * skin half way along that is lit more nearly as its two ends would have it. `cost` is how far out a side between two points is.
 */
function alongTheCurve(tris: number[][], flats: readonly Flat[], rings: readonly (readonly number[])[], cost: (a: number, b: number) => number) {
  const key = (a: number, b: number) => Math.min(a, b) * 100000 + Math.max(a, b);
  const fixed = new Set(rings.flatMap((r) => r.map((a, i) => key(a, r[(i + 1) % r.length]))));
  const known = new Map<number, number>();
  const off = (a: number, b: number) => {
    const k = key(a, b);
    let e = known.get(k);
    if (e === undefined) {
      e = cost(a, b);
      known.set(k, e);
    }
    return e;
  };
  const turn = (a: number, b: number, c: number) => (flats[b][0] - flats[a][0]) * (flats[c][1] - flats[a][1]) - (flats[b][1] - flats[a][1]) * (flats[c][0] - flats[a][0]);
  for (let go = 0; go < 12; go++) {
    let swaps = 0;
    const sides = new Map<number, number>(); // each side's first triangle
    const touched = new Set<number>();
    for (let i = 0; i < tris.length; i++) {
      for (let k = 0; k < 3; k++) {
        const [a, b, c] = [tris[i][k], tris[i][(k + 1) % 3], tris[i][(k + 2) % 3]];
        const s = key(a, b);
        const j = sides.get(s);
        if (j === undefined) {
          sides.set(s, i);
          continue;
        }
        if (fixed.has(s) || touched.has(i) || touched.has(j)) continue;
        const o = tris[j].find((p) => p !== a && p !== b);
        if (o === undefined) continue;
        const [t1, t2] = [turn(c, o, a), turn(c, o, b)];
        const least = 0.02 * Math.hypot(flats[c][0] - flats[o][0], flats[c][1] - flats[o][1]) ** 2;
        if (t1 * t2 >= 0 || Math.min(Math.abs(t1), Math.abs(t2)) < least || off(c, o) > off(a, b) - 1e-6) continue; // (only where the four make a proper kite)
        tris[i] = [c, o, a];
        tris[j] = [c, o, b];
        touched.add(i).add(j);
        swaps++;
        break;
      }
    }
    if (!swaps) return;
  }
}

/** Bare triangles: points, their normals and the index. */
export interface Panel { position: number[]; normal: number[]; index: number[] }

export interface CutOptions {
  /** The way the panel faces, near enough: every part of it has to be seen from there. */
  facing: Vec;
  holes?: readonly (readonly Point[])[];
  /** How far apart the points inside it are. */
  step?: number;
  /** Rows of points this far in from its edge, for one whose edge the skin rolls over: the rounding then has whole rows to turn on, not a ragged few. */
  rows?: readonly number[];
  /** Lines across it that its points should lie along: a pressed crease, a lip. */
  through?: readonly (readonly Point[])[];
  /** The most the skin may turn between one of its points and the next (radians): where it turns more, there are more points. */
  turn?: number;
  /** How far off the skin it lies: negative for glass behind its rubber. */
  depth?: number;
  /** How deep the edges with a gap are turned in. */
  lip?: number;
}

/** A panel cut out of the skin: the loop its `edges` make in order, less the `holes`. */
export function cutPanel(skin: Skin, edges: readonly Edge[], { facing, holes = [], step = 0.1, rows = [], through = [], turn = 0.3, depth = 0, lip = 0.014 }: CutOptions): Panel {
  const d = unit(facing);
  const right = unit(cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d));
  const up = cross(d, right); // right, up and d make a right-handed frame, so a loop going anticlockwise is seen from outside
  const flat = (p: Vec): Flat => [dot(p, right), dot(p, up)];
  // The loop, each point with the gap of the pieces either side of it.
  let loop: { at: Flat; before: number; after: number; deep: number }[] = [];
  for (const e of edges) {
    const gap = e.gap ?? 0;
    e.line.forEach((p, i) => {
      const at = flat(p);
      const last = loop[loop.length - 1];
      if (last && Math.hypot(last.at[0] - at[0], last.at[1] - at[1]) < 1e-3) {
        if (i === 0) last.after = gap;
        return;
      }
      loop.push({ at, before: i === 0 ? 0 : gap, after: i === e.line.length - 1 ? 0 : gap, deep: dot(p, d) });
    });
  }
  const first = loop[0];
  const end = loop[loop.length - 1];
  if (Math.hypot(first.at[0] - end.at[0], first.at[1] - end.at[1]) < 1e-3) {
    first.before = end.before;
    loop.pop();
  }
  const area = loop.reduce((s, q, i) => {
    const r = loop[(i + 1) % loop.length].at;
    return s + q.at[0] * r[1] - r[0] * q.at[1];
  }, 0);
  if (area < 0) loop = loop.reverse().map((q) => ({ ...q, before: q.after, after: q.before }));
  // Stand it back from the lines with a gap: each point moves in off the pieces either side of it.
  const rim = loop.map((q, i): Flat => {
    const a = loop[(i + loop.length - 1) % loop.length].at;
    const b = loop[(i + 1) % loop.length].at;
    const n = (p: Flat, r: Flat): Flat => {
      const l = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1;
      return [-(r[1] - p[1]) / l, (r[0] - p[0]) / l];
    };
    const n1 = n(a, q.at);
    const n2 = n(q.at, b);
    const det = n1[0] * n2[1] - n1[1] * n2[0];
    if (Math.abs(det) < 0.25) {
      const g = Math.max(q.before, q.after);
      return [q.at[0] + ((n1[0] + n2[0]) / 2) * g, q.at[1] + ((n1[1] + n2[1]) / 2) * g];
    }
    return [q.at[0] + (q.before * n2[1] - q.after * n1[1]) / det, q.at[1] + (q.after * n1[0] - q.before * n2[0]) / det];
  });
  const bores = holes.map((h) => h.map(flat));
  const flats: Flat[] = [];
  const deep: number[] = [];
  const put = (p: Flat, z: number) => {
    flats.push(p);
    deep.push(z);
    return flats.length - 1;
  };
  const rings = [rim.map((p, i) => put(p, loop[i].deep)), ...bores.map((h, k) => h.map((p, i) => put(p, dot(holes[k][i], d))))];
  // Points inside it, in staggered rows, clear of its edges.
  const [x0, x1] = [Math.min(...rim.map((p) => p[0])), Math.max(...rim.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...rim.map((p) => p[1])), Math.max(...rim.map((p) => p[1]))];
  const mean = deep.reduce((s, z) => s + z, 0) / deep.length;
  let taken = 0; // how far in from the edge the rows reach: the staggered points start past them
  for (const r of rows) {
    let since = step;
    rim.forEach((a, i) => {
      const b = rim[(i + 1) % rim.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-6) return;
      for (let t = step * 0.8 - since; t < l; t += step * 0.8) {
        since = -t;
        if (t < 0) continue;
        const p: Flat = [a[0] + ((b[0] - a[0]) * t - (b[1] - a[1]) * r) / l, a[1] + ((b[1] - a[1]) * t + (b[0] - a[0]) * r) / l];
        if (inLoop(p, rim) && toLoop(p, rim) > r * 0.95 && bores.every((h) => !inLoop(p, h) && toLoop(p, h) > r * 0.95)) put(p, mean);
      }
      since += l;
    });
    taken = Math.max(taken, r);
  }
  const lines: Flat[] = through.flatMap((l) => l.map(flat));
  const depths = through.flatMap((l) => l.map((p) => dot(p, d)));
  for (const [i, p] of lines.entries()) if (lines.slice(0, i).every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.004) && inLoop(p, rim) && toLoop(p, rim) > 0.006 && bores.every((h) => !inLoop(p, h) && toLoop(p, h) > 0.006)) put(p, depths[i]);
  const known = flats.length;
  const nearest = (p: Flat) => { // the depth of the nearest point there is one for: from the panel's mean, a point round a corner could land on another part of the skin
    let [best, z] = [Infinity, mean];
    for (let i = 0; i < known; i++) {
      const l = Math.hypot(flats[i][0] - p[0], flats[i][1] - p[1]);
      if (l < best) [best, z] = [l, deep[i]];
    }
    return z;
  };
  let row = 0;
  for (let y = y0 + step * 0.5; y < y1; y += step * 0.87, row++) {
    for (let x = x0 + (row % 2 ? 0.5 : 0) * step; x < x1; x += step) {
      const p: Flat = [x, y];
      if (inLoop(p, rim) && toLoop(p, rim) > taken + step * 0.45 && bores.every((h) => !inLoop(p, h) && toLoop(p, h) > step * 0.45) && lines.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > step * 0.4)) put(p, nearest(p));
    }
  }
  // Fill it, and where a piece of its edge is not a side of any triangle, put a point in the middle of that piece and fill it again.
  // Then, for as long as the skin turns more than `turn` along one of the triangles' sides, a point goes in the middle of that side too.
  const ways: Point[] = [];
  const way = (i: number) => (ways[i] ??= skin.normal(skin.onto([0, 1, 2].map((j) => right[j] * flats[i][0] + up[j] * flats[i][1] + d[j] * deep[i]), d)));
  let tris: number[][] = [];
  for (let go = 0; go < 10; go++) {
    tris = delaunay(flats);
    const sides = new Set(tris.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]].map(([p, q]) => Math.min(p, q) * 100000 + Math.max(p, q))));
    let whole = true;
    for (const ring of rings) {
      for (let i = ring.length - 1; i >= 0; i--) {
        const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
        if (sides.has(Math.min(a, b) * 100000 + Math.max(a, b))) continue;
        whole = false;
        ring.splice(i + 1, 0, put([(flats[a][0] + flats[b][0]) / 2, (flats[a][1] + flats[b][1]) / 2], (deep[a] + deep[b]) / 2));
      }
    }
    if (whole && go > 6) break;
    let more = 0;
    if (go < 6) {
      const shut = new Set(rings.flatMap((ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).map(([p, q]) => Math.min(p, q) * 100000 + Math.max(p, q))));
      const [outside, ...inside] = rings.map((r) => r.map((i) => flats[i]));
      const seen = new Set<number>();
      const added: Flat[] = [];
      for (const t of tris) {
        for (let k = 0; k < 3; k++) {
          const [a, b] = [t[k], t[(k + 1) % 3]];
          const key = Math.min(a, b) * 100000 + Math.max(a, b);
          if (seen.has(key) || shut.has(key)) continue;
          seen.add(key);
          const [p, q] = [flats[a], flats[b]];
          const l = Math.hypot(p[0] - q[0], p[1] - q[1]);
          const same = dot(way(a), way(b));
          if (same > Math.cos(turn) || l < (same > 0.8 ? 0.03 : 0.012)) continue; // (a tight corner is cut finer)
          const m: Flat = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          if (!inLoop(m, outside) || toLoop(m, outside) < 0.005 || inside.some((h) => inLoop(m, h) || toLoop(m, h) < 0.005) || added.some((r) => Math.hypot(r[0] - m[0], r[1] - m[1]) < l * 0.4)) continue;
          added.push(m);
          put(m, (deep[a] + deep[b]) / 2);
          more++;
        }
      }
    }
    if (whole && !more) break;
  }
  const spots: Point[] = [];
  const spot = (i: number) => (spots[i] ??= skin.onto([0, 1, 2].map((j) => right[j] * flats[i][0] + up[j] * flats[i][1] + d[j] * deep[i]), d));
  alongTheCurve(tris, flats, rings, (a, b) => {
    const [p, q] = [way(a), way(b)];
    const m: Point = [(spot(a)[0] + spot(b)[0]) / 2, (spot(a)[1] + spot(b)[1]) / 2, (spot(a)[2] + spot(b)[2]) / 2];
    const lit = 1 - dot(unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]]), skin.normal(skin.onto(m, d)));
    return lit + 20 * Math.max(0, skin.f(...m) - 0.0002); // (and a side that would stand off the skin, across a hollow, costs too)
  });
  const [outer, ...inner] = rings.map((r) => r.map((i) => flats[i]));
  const out: Panel = { position: [], normal: [], index: [] };
  const normals: Point[] = [];
  const points: Point[] = [];
  flats.forEach((p, i) => {
    const on = skin.onto([0, 1, 2].map((j) => right[j] * p[0] + up[j] * p[1] + d[j] * deep[i]), d);
    const n = skin.normal(on);
    normals.push(n);
    points.push(move(on, n, depth));
    out.position.push(...points[i]);
    out.normal.push(...n);
  });
  for (const [a, b, c] of tris) {
    const m: Flat = [(flats[a][0] + flats[b][0] + flats[c][0]) / 3, (flats[a][1] + flats[b][1] + flats[c][1]) / 3];
    if (!inLoop(m, outer) || inner.some((h) => inLoop(m, h))) continue;
    const turn = (flats[b][0] - flats[a][0]) * (flats[c][1] - flats[a][1]) - (flats[b][1] - flats[a][1]) * (flats[c][0] - flats[a][0]);
    if (Math.abs(turn) < 1e-9) continue;
    out.index.push(a, ...(turn > 0 ? [b, c] : [c, b]));
  }
  // The turned-in edges, wherever the panel stands back from its line.
  if (lip > 0) {
    for (let i = 0; i < rim.length; i++) {
      if (!loop[i].after) continue;
      const [a, b] = [rings[0].indexOf(i), (i + 1) % rim.length];
      const run = [i];
      for (let k = a + 1; rings[0][k % rings[0].length] !== b; k++) run.push(rings[0][k % rings[0].length]);
      run.push(b);
      for (let k = 0; k + 1 < run.length; k++) turnIn(out, points[run[k]], points[run[k + 1]], normals[run[k]], normals[run[k + 1]], lip);
    }
  }
  return out;
}

/**
 * One piece of a turned-in edge: from a to b along the panel's rim, `deep` in off the skin. It is lit as if it faced into the car more than out of
 * the panel, so a shut line stays dark from every side: lit as it lies, its sunny edge showed as a bright thread.
 */
function turnIn(out: Panel, a: Point, b: Point, na: Point, nb: Point, deep: number) {
  const out0 = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], na));
  const face = unit([out0[0] * 0.1 - na[0], out0[1] * 0.1 - na[1], out0[2] * 0.1 - na[2]]);
  const at = out.position.length / 3;
  for (const p of [a, b, move(b, nb, -deep), move(a, na, -deep)]) {
    out.position.push(...p);
    out.normal.push(...face);
  }
  out.index.push(at, at + 2, at + 1, at, at + 3, at + 2);
}

/** A panel's triangles in two, those whose middle `takes` says yes to and the rest: two parts by name that are still one piece to the light. */
export function parted(p: Panel, takes: (at: Point) => boolean): [Panel, Panel] {
  const some: Panel = { position: p.position, normal: p.normal, index: [] };
  const rest: Panel = { position: p.position, normal: p.normal, index: [] };
  for (let i = 0; i < p.index.length; i += 3) {
    const t = p.index.slice(i, i + 3);
    const mid = [0, 1, 2].map((j) => t.reduce((s, k) => s + p.position[k * 3 + j], 0) / 3);
    (takes([mid[0], mid[1], mid[2]]) ? some : rest).index.push(...t);
  }
  return [used(some), used(rest)];
}

/** A panel with only the points its triangles use. */
function used(p: Panel): Panel {
  const out: Panel = { position: [], normal: [], index: [] };
  const at = new Map<number, number>();
  for (const k of p.index) {
    let i = at.get(k);
    if (i === undefined) {
      i = at.size;
      at.set(k, i);
      out.position.push(...p.position.slice(k * 3, k * 3 + 3));
      out.normal.push(...p.normal.slice(k * 3, k * 3 + 3));
    }
    out.index.push(i);
  }
  return out;
}

/** A panel with its back drawn as well, for one in a material that only shows from the front. */
export function backed(p: Panel): Panel {
  const n = p.position.length / 3;
  const index = [...p.index];
  for (let i = 0; i < p.index.length; i += 3) index.push(p.index[i] + n, p.index[i + 2] + n, p.index[i + 1] + n);
  return { position: [...p.position, ...p.position], normal: [...p.normal, ...p.normal.map((v) => -v)], index };
}

/** Flat pieces between one line and the next, each lit as it lies: the inside of an edge, a return. The lines have as many points as each other. */
export function strip(lines: readonly (readonly Point[])[]): Panel {
  const out: Panel = { position: [], normal: [], index: [] };
  for (let l = 0; l + 1 < lines.length; l++) {
    for (let i = 0; i + 1 < lines[l].length; i++) {
      const [a, b, c, d] = [lines[l][i], lines[l][i + 1], lines[l + 1][i + 1], lines[l + 1][i]];
      const n = unit(cross([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]]));
      const at = out.position.length / 3;
      for (const p of [a, b, c, d]) {
        out.position.push(...p);
        out.normal.push(...n);
      }
      out.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  }
  return out;
}

/** A strip of the skin between two lines with as many points as each other, `rows` across: a sill, a skirt under a valance. */
export function ribbon(skin: Skin, a: readonly Point[], b: readonly Point[], { rows = 2, depth = 0 }: { rows?: number; depth?: number } = {}): Panel {
  const out: Panel = { position: [], normal: [], index: [] };
  a.forEach((p, i) => {
    const q = b[Math.min(i, b.length - 1)];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const on = skin.onto([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
      const n = skin.normal(on);
      out.position.push(...move(on, n, depth));
      out.normal.push(...n);
    }
  });
  const w = rows + 1;
  for (let i = 0; i + 1 < a.length; i++) {
    for (let r = 0; r < rows; r++) {
      const [p, q, u, v] = [i * w + r, i * w + r + 1, (i + 1) * w + r, (i + 1) * w + r + 1];
      const at = (k: number) => out.position.slice(k * 3, k * 3 + 3);
      const [pp, pq, pu] = [at(p), at(q), at(u)];
      const way = dot(cross([pq[0] - pp[0], pq[1] - pp[1], pq[2] - pp[2]], [pu[0] - pp[0], pu[1] - pp[1], pu[2] - pp[2]]), out.normal.slice(p * 3, p * 3 + 3));
      if (way > 0) out.index.push(p, q, u, q, v, u);
      else out.index.push(p, u, q, q, u, v);
    }
  }
  return out;
}

export interface SweepOptions {
  closed?: boolean;
  /** Which way is out at a point of the line: the skin's own way unless it is given (a bumper's is level). */
  out?: (p: Point) => Point;
  /** Close the two ends (not wanted where they run into something). */
  caps?: boolean;
  /** How far the line may turn before a point of it is kept (radians); 0 keeps every one, as a strip that must follow a panel's edge does. */
  turn?: number;
  /** How far from each end the section shrinks away to nothing (m), for a moulding that runs out into the panel. */
  runOut?: number;
}

/** A line with the points it can do without left out: one is kept every `step`, and wherever the line turns. */
function thinned(line: readonly Point[], step: number, turn: number, closed: boolean): Point[] {
  if (!turn) return [...line];
  const out: Point[] = [];
  line.forEach((p, i) => {
    const [a, b] = [out[out.length - 1], line[i + 1]];
    if (!a || !b || far(a, p) >= step || dot(unit([p[0] - a[0], p[1] - a[1], p[2] - a[2]]), unit([b[0] - p[0], b[1] - p[1], b[2] - p[2]])) < Math.cos(turn)) out.push(p);
  });
  return closed || out.length > 1 ? out : [...line];
}

/** A moulding along a line: its section `shape`, points [across, out] going round from one edge over the top to the other, in metres. */
export function sweep(skin: Skin, along: readonly Point[], shape: readonly (readonly [number, number])[], { closed = false, out: way, caps = true, turn = 0.17, runOut = 0 }: SweepOptions = {}): Panel {
  const out: Panel = { position: [], normal: [], index: [] };
  const line = thinned(along, 0.08, turn, closed);
  const n = line.length;
  const rows = line.map((p, i) => {
    const a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)];
    const b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const ahead = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const up = way ? way(p) : skin.normal(p);
    const over = unit(cross(up, ahead));
    const from = Math.min(far(p, line[0]), far(p, line[n - 1]));
    return { p, up, over, ahead, size: runOut ? Math.max(0.05, Math.min(1, from / runOut)) : 1 };
  });
  const at = (r: (typeof rows)[number], s: readonly [number, number]): Point => move(move(r.p, r.over, s[0] * r.size), r.up, s[1] * r.size);
  for (let k = 0; k + 1 < shape.length; k++) {
    const [s, t] = [shape[k], shape[k + 1]];
    const l = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1;
    const [fx, fy] = [-(t[1] - s[1]) / l, (t[0] - s[0]) / l]; // the section's own way out along this piece of it
    const base = out.position.length / 3;
    for (const r of rows) {
      const face = unit([0, 1, 2].map((j) => r.over[j] * fx + r.up[j] * fy));
      out.position.push(...at(r, s), ...at(r, t));
      out.normal.push(...face, ...face);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = base + i * 2;
      const b = base + ((i + 1) % n) * 2;
      out.index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  if (caps && !closed) {
    for (const sign of [-1, 1]) {
      const r = rows[sign < 0 ? 0 : n - 1];
      const base = out.position.length / 3;
      for (const s of shape) {
        out.position.push(...at(r, s));
        out.normal.push(...r.ahead.map((v) => v * sign));
      }
      for (let k = 1; k + 1 < shape.length; k++) out.index.push(base, base + (sign > 0 ? k + 1 : k), base + (sign > 0 ? k : k + 1));
    }
  }
  return out;
}

/** Several pieces as one. */
export function joined(...parts: readonly Panel[]): Panel {
  const out: Panel = { position: [], normal: [], index: [] };
  for (const p of parts) {
    const at = out.position.length / 3;
    for (const v of p.position) out.position.push(v);
    for (const v of p.normal) out.normal.push(v);
    for (const i of p.index) out.index.push(i + at);
  }
  return out;
}

/** A piece of the left side as the right side's. */
export function mirrored(p: Panel): Panel {
  const flip = (a: readonly number[]) => a.map((v, i) => (i % 3 === 0 ? -v : v));
  const index: number[] = [];
  for (let i = 0; i < p.index.length; i += 3) index.push(p.index[i], p.index[i + 2], p.index[i + 1]);
  return { position: flip(p.position), normal: flip(p.normal), index };
}

/** A piece as a geometry, moved by `-from` (into the frame of a door or a hatch whose hinge is there). */
export function panelGeometry(p: Panel, from: Vec = [0, 0, 0]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.position.map((v, i) => v - from[i % 3]), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.normal, 3));
  g.setIndex(p.index);
  return g;
}
