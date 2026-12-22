// Garments cut from her body mesh, as plain data (no Three.js), so the cutting can be tested.
//
// Her body is coarse (a single triangle runs from her shoulder nearly to her jaw), so a garment made of whole body triangles
// can only stop where those triangles do. Here the triangles are split along a smooth line instead, adding vertices of the
// garment's own, so an edge goes exactly where it should whatever the body's triangles are like.
//
// A vertex carries two positions: `bind`, where the body mesh stores it (the model's bind pose, a T-pose turned a quarter
// round from the way she stands), and `rest`, where it is in the pose she stands in, front +z and her left +x, which is the
// frame her bones are measured in. Decisions (where an edge goes, how far out) are made on `rest`; the garment is built on
// `bind`, because that is what gets skinned. `skin` is the affine map from one to the other (12 numbers, a 3x4 matrix by
// rows), so a shape worked out in the rest frame can be carried back. `weights` are [bone index, weight] pairs, at most 4.

/** A point or a direction, [x, y, z]. */
export type V3 = number[];

/** A point of her body or a garment: where it is stood (`rest`) and in the bind pose (`bind`), its skinning and its normal. */
export interface GarmentVert {
  rest: V3;
  bind: V3;
  normal: V3;
  weights: number[][]; // [bone index, weight] pairs, at most 4
  skin: number[]; // the affine map from bind to rest, 3x4 by rows
  edge?: string | null; // null: on a line cut in with no name (polo.ts, a rugby shirt's vents)
  apart?: boolean;
  outside?: boolean;
  held?: boolean;
  from?: number[][]; // where on her body it is: [body vertex, share] pairs (#1687)
  rib?: number[]; // a knit's place round her (polo.js ribCoords, #868)
  hoop?: number[]; // where in a rugby shirt's hoops it is (polo.ts hoopCoords, #869)
  lipOf?: number; // a turned-in edge's copy: the point it was copied from (polo.ts buildTop)
}

/** A mesh of them: triangles as three indices into `verts`. */
export interface GarmentMesh<V extends GarmentVert = GarmentVert> { verts: V[], tris: number[][] }

/** What unfold reads and moves of a point: where it stands, where it is in her stored pose, its skinning, and whether it is held. */
export interface UnfoldVert { rest: V3, bind?: V3, skin: number[], held?: boolean, edge?: string | null }

/** Her body, as the garments are fitted to it. */
export interface BodyData {
  verts: GarmentVert[];
  index: ArrayLike<number>;
  bones: Record<string, V3> & { Neck: V3 };
  boneNames: string[];
  paint(i: number): string | undefined;
  middle?: (y: number) => number;
}

const lerp = (a: number[], b: number[], t: number): number[] => a.map((v, k) => v + (b[k] - v) * t);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const vec = { lerp, sub, add, scale, dot, cross, norm };

/** Applies a 3x4 affine (by rows) to a point. */
export function applySkin(m: number[], p: V3): V3 {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
}

/** Applies only the 3x3 part of a 3x4 affine to a direction. */
export function applySkinDir(m: number[], d: V3): V3 {
  return [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[4] * d[0] + m[5] * d[1] + m[6] * d[2], m[8] * d[0] + m[9] * d[1] + m[10] * d[2]];
}

/** Carries a rest-frame direction back to the bind frame: the inverse of the 3x3 part. */
export function unskinDir(m: number[], d: V3): V3 {
  const [a, b, c, , e, f, g, , h, i, j] = m;
  const det = a * (f * j - g * i) - b * (e * j - g * h) + c * (e * i - f * h);
  const inv = [f * j - g * i, c * i - b * j, b * g - c * f, g * h - e * j, a * j - c * h, c * e - a * g, e * i - f * h, b * h - a * i, a * f - b * e];
  return [
    (inv[0] * d[0] + inv[1] * d[1] + inv[2] * d[2]) / det,
    (inv[3] * d[0] + inv[4] * d[1] + inv[5] * d[2]) / det,
    (inv[6] * d[0] + inv[7] * d[1] + inv[8] * d[2]) / det,
  ];
}

/** Carries a rest-frame point back to the bind frame. */
export function unskin(m: number[], p: V3): V3 {
  return unskinDir(m, [p[0] - m[3], p[1] - m[7], p[2] - m[11]]);
}

/** Skin weights between two vertices' weights: blended, the strongest four kept and summing to 1. */
export function blendWeights(a: number[][], b: number[][], t: number): number[][] {
  const sum = new Map<number, number>();
  for (const [bone, w] of a) sum.set(bone, (sum.get(bone) ?? 0) + w * (1 - t));
  for (const [bone, w] of b) sum.set(bone, (sum.get(bone) ?? 0) + w * t);
  const top = [...sum].filter(([, w]) => w > 0).sort((x, y) => y[1] - x[1]).slice(0, 4);
  const total = top.reduce((s, [, w]) => s + w, 0) || 1;
  return top.map(([bone, w]) => [bone, w / total]);
}

/** A vertex part way from a to b: everything interpolated, `rest` kept consistent with `bind` through the blended skin. */
export function between(a: GarmentVert, b: GarmentVert, t: number, bind: V3 | null = null): GarmentVert {
  const skin = lerp(a.skin, b.skin, t);
  const p = bind ?? lerp(a.bind, b.bind, t);
  const out: GarmentVert = { bind: p, rest: applySkin(skin, p), normal: norm(lerp(a.normal, b.normal, t)), weights: blendWeights(a.weights, b.weights, t), skin };
  if (a.from && b.from) out.from = blendFrom(a.from, b.from, t);
  const bRib = b.rib;
  if (a.rib && bRib) out.rib = a.rib.map((x, k) => x + (bRib[k] - x) * t); // a knit's place round her (polo.js ribCoords, #868)
  return out;
}

/** Where on her body a point is: [[body vertex, share], ...] for each of a and b, blended (#1687; every share kept, so it stays exact). */
function blendFrom(a: number[][], b: number[][], t: number): number[][] {
  const sum = new Map<number, number>();
  for (const [i, w] of a) sum.set(i, (sum.get(i) ?? 0) + w * (1 - t));
  for (const [i, w] of b) sum.set(i, (sum.get(i) ?? 0) + w * t);
  return [...sum].filter(([, w]) => w > 1e-6);
}

/**
 * The garment's piece of the body: the triangles `keepTri(a, b, c)` picks from the body's (flat shaded, so its corners are
 * separate vertices), with the corners at one spot welded into one vertex whose normal is the average of the faces there.
 * `verts[i]` is the body's vertex i ({ bind, rest, normal, weights, skin }).
 */
export function weld(verts: GarmentVert[], index: ArrayLike<number>, keepTri: (a: number, b: number, c: number) => unknown): GarmentMesh {
  const key = (p: V3) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)},${Math.round(p[2] * 1e5)}`;
  const normals = new Map<string, V3>();
  for (const v of verts) normals.set(key(v.bind), add(normals.get(key(v.bind)) ?? [0, 0, 0], v.normal));
  const ids = new Map<string, number>();
  const out: GarmentMesh = { verts: [], tris: [] };
  const id = (i: number): number => {
    const k = key(verts[i].bind);
    let at = ids.get(k);
    if (at === undefined) {
      at = out.verts.length;
      ids.set(k, at);
      out.verts.push({ ...verts[i], normal: norm(normals.get(k) ?? [0, 0, 0]) });
    }
    return at;
  };
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    if (keepTri(a, b, c)) out.tris.push([id(a), id(b), id(c)]);
  }
  return out;
}

/**
 * The mesh with only the points its triangles use, in the order first used, the triangles renumbered to match: the same
 * triangles in the same places. A cut leaves the points on its far side behind, and every point is sent to the GPU whether
 * drawn or not (#1858). A per-point `shade` is kept in step.
 */
export function compact<M extends GarmentMesh<GarmentVert> & { shade?: number[] }>(mesh: M): M {
  const ids = new Map<number, number>();
  const order: number[] = [];
  const tris = mesh.tris.map((t) =>
    t.map((i) => {
      let at = ids.get(i);
      if (at === undefined) {
        at = order.length;
        ids.set(i, at);
        order.push(i);
      }
      return at;
    }),
  );
  const out: M = { ...mesh, verts: order.map((i) => mesh.verts[i]), tris };
  const shade = mesh.shade;
  if (shade) out.shade = order.map((i) => shade[i]);
  return out;
}

/**
 * Each triangle into four, the new points on each edge pushed out on to a curved surface through the corners' normals
 * (Phong tessellation), so the garment comes out rounder than the low-poly body under it. `round` is how far (0 flat, 1 full),
 * or a function of the edge's two vertices giving it.
 */
export function subdivide(mesh: GarmentMesh, round: number | ((a: GarmentVert, b: GarmentVert) => number) = 0.75): GarmentMesh {
  const verts = mesh.verts.slice();
  const mids = new Map<string, number>();
  const mid = (a: number, b: number): number => {
    const k = a < b ? `${a},${b}` : `${b},${a}`;
    let at = mids.get(k);
    if (at === undefined) {
      const A = verts[a];
      const B = verts[b];
      const p = lerp(A.bind, B.bind, 0.5);
      const onA = sub(p, scale(A.normal, dot(sub(p, A.bind), A.normal)));
      const onB = sub(p, scale(B.normal, dot(sub(p, B.bind), B.normal)));
      at = verts.length;
      mids.set(k, at);
      const r = typeof round === 'function' ? round(A, B) : round;
      verts.push(between(A, B, 0.5, lerp(p, lerp(onA, onB, 0.5), r)));
    }
    return at;
  };
  const tris: number[][] = [];
  for (const [a, b, c] of mesh.tris) {
    const ab = mid(a, b);
    const bc = mid(b, c);
    const ca = mid(c, a);
    tris.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
  }
  return { verts, tris };
}

/**
 * Cuts the mesh along where `field(vertex)` is 0, keeping the side where it's below 0. Triangles across the line are split
 * on it, the new points shared between neighbours (so no cracks) and tagged `edge: tag`. With `keep: 'both'` nothing is
 * thrown away: the line is only drawn into the mesh, and the far side gets its own copies of the points on it, marked
 * `outside` (so a colour can change sharply there); `sides` then says which side each triangle is on ('in' or 'out'). With
 * `keep: 'split'` both sides are kept sharing the points on the line: the line is only drawn in, so a later cut whose field
 * bends there (a V's point) can follow it exactly.
 */
export function cut(mesh: GarmentMesh, field: (v: GarmentVert) => number, tag: string | null, { keep = 'in' }: { keep?: string } = {}): GarmentMesh & { sides?: string[] } {
  const verts = mesh.verts.slice();
  const f = verts.map((v) => field(v));
  const both = keep === 'both';
  const split = keep === 'split'; // both sides kept and the points on the line shared: the line only drawn in
  const onLine = new Map<string, number>();
  const copies = new Map<number, number>();
  const point = (a: number, b: number): number => {
    const k = a < b ? `${a},${b}` : `${b},${a}`;
    let at = onLine.get(k);
    if (at === undefined) {
      const t = f[a] / (f[a] - f[b]);
      at = verts.length;
      onLine.set(k, at);
      verts.push({ ...between(verts[a], verts[b], t), edge: tag });
      f.push(0);
    }
    return at;
  };
  const outCopy = (i: number): number => {
    if (!both || f[i] !== 0 || verts[i].edge !== tag) return i;
    let at = copies.get(i);
    if (at === undefined) {
      at = verts.length;
      copies.set(i, at);
      verts.push({ ...verts[i], outside: true });
      f.push(0);
    }
    return at;
  };
  const tris: number[][] = [];
  const sides: string[] = [];
  const emit = (tri: number[], side: string) => {
    if (split) {
      tris.push(tri);
      return;
    }
    if (side === 'out' && !both) return;
    tris.push(side === 'out' ? tri.map(outCopy) : tri);
    sides.push(side);
  };
  mesh.tris.forEach((tri) => {
    const inside = tri.map((i) => f[i] <= 0);
    const count = inside.filter(Boolean).length;
    if (count === 3 || count === 0) {
      emit(tri, count === 3 ? 'in' : 'out');
      return;
    }
    // Rotate so the odd one out is first, keeping the winding.
    const odd = count === 1 ? inside.indexOf(true) : inside.indexOf(false);
    const [a, b, c] = [tri[odd], tri[(odd + 1) % 3], tri[(odd + 2) % 3]];
    const ab = point(a, b);
    const ca = point(c, a);
    const lone = [a, ab, ca];
    const pair = [[ab, b, c], [ab, c, ca]];
    const loneSide = count === 1 ? 'in' : 'out';
    const pairSide = count === 1 ? 'out' : 'in';
    emit(lone, loneSide);
    for (const p of pair) emit(p, pairSide);
  });
  // A triangle's side is about this cut only; earlier cuts' sides are dropped.
  return both ? { verts, tris, sides } : { verts, tris };
}

/** Edges used by only one triangle (the garment's open edges), each as [a, b] in its triangle's winding. */
export function openEdges(mesh: { tris: number[][] }): number[][] {
  const count = new Map<string, number>();
  for (const [a, b, c] of mesh.tris) {
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k = p < q ? `${p},${q}` : `${q},${p}`;
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  }
  const out: number[][] = [];
  for (const [a, b, c] of mesh.tris) {
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k = p < q ? `${p},${q}` : `${q},${p}`;
      if (count.get(k) === 1) out.push([p, q]);
    }
  }
  return out;
}

/** The open edges joined into loops (each a list of vertex ids, in order). */
export function edgeLoops(mesh: { tris: number[][] }): number[][] {
  const next = new Map<number, number>();
  for (const [a, b] of openEdges(mesh)) next.set(a, b);
  const loops: number[][] = [];
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: number[] = [];
    let v: number | undefined = start;
    while (v !== undefined && !seen.has(v)) {
      seen.add(v);
      loop.push(v);
      v = next.get(v);
    }
    loops.push(loop);
  }
  return loops;
}

/** Where a ray met a mesh: the triangle, how far along the ray, and the weights of the triangle's three corners. */
export interface RayHit { tri: number[], t: number, bary: number[] }

/**
 * Where a ray first meets the mesh, using each vertex's `pos(vertex)` (by default its rest position): the triangle, the
 * distance, and the weights of its three corners. Null if it misses.
 */
export function rayHit<V extends { rest: V3 }>(mesh: { verts: V[], tris: number[][] }, origin: V3, dir: V3, pos: (v: V) => V3 = (v) => v.rest): RayHit | null {
  return hitIn(mesh.verts, mesh.tris, 0, mesh.tris.length, origin, dir, pos, null);
}

const RUN = 16; // triangles in each run a ray caster boxes
const RUN_PAD = 1e-5; // metres each run's box is grown by: far more than rounding can put a hit outside it

/**
 * `rayHit` made ready for many rays at one mesh that doesn't move while they are fired (#2022). Its triangles are taken in runs of
 * RUN in their own order, each with a box round it, and a ray tries only the runs whose box it passes through, each by rayHit's own
 * arithmetic: a triangle in a run it misses can't be hit, and the runs go in order with the nearer hit kept only when strictly nearer,
 * so it finds the same triangle, distance and weights as `rayHit` on the whole mesh. A fitting fires hundreds of rays at the same
 * cloth (a collar's fall, a tie, a placket), and trying every triangle for each was the largest part of the time one took.
 */
export function rayCaster<V extends { rest: V3 }>(mesh: { verts: V[], tris: number[][] }, pos: (v: V) => V3 = (v) => v.rest): (origin: V3, dir: V3) => RayHit | null {
  const { verts, tris } = mesh;
  const boxes = new Float64Array(Math.ceil(tris.length / RUN) * 6);
  for (let r = 0; r * RUN < tris.length; r++) {
    const b = r * 6;
    boxes.fill(Infinity, b, b + 3);
    boxes.fill(-Infinity, b + 3, b + 6);
    for (let t = r * RUN; t < Math.min(tris.length, (r + 1) * RUN); t++) {
      for (const i of tris[t]) {
        const p = pos(verts[i]);
        for (let j = 0; j < 3; j++) {
          if (p[j] < boxes[b + j]) boxes[b + j] = p[j];
          if (p[j] > boxes[b + 3 + j]) boxes[b + 3 + j] = p[j];
        }
      }
    }
    for (let j = 0; j < 3; j++) {
      boxes[b + j] -= RUN_PAD;
      boxes[b + 3 + j] += RUN_PAD;
    }
  }
  return (origin, dir) => {
    let best: RayHit | null = null;
    for (let r = 0; r * RUN < tris.length; r++) {
      if (!rayMeetsBox(origin, dir, boxes, r * 6)) continue;
      best = hitIn(verts, tris, r * RUN, Math.min(tris.length, (r + 1) * RUN), origin, dir, pos, best);
    }
    return best;
  };
}

/** Whether the ray from `o` along `d` (ahead of `o` only) passes through the box at `boxes[b]` (its least x, y, z, then its most). */
function rayMeetsBox(o: V3, d: V3, boxes: Float64Array, b: number): boolean {
  let near = 0;
  let far = Infinity;
  for (let j = 0; j < 3; j++) {
    const lo = boxes[b + j];
    const hi = boxes[b + 3 + j];
    if (d[j] === 0) {
      if (o[j] < lo || o[j] > hi) return false;
      continue;
    }
    const a = (lo - o[j]) / d[j];
    const c = (hi - o[j]) / d[j];
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
    if (near > far) return false;
  }
  return true;
}

/** rayHit's loop over `tris[from]` to `tris[to - 1]`, keeping `best` unless a triangle is met strictly nearer. */
function hitIn<V extends { rest: V3 }>(verts: V[], tris: number[][], from: number, to: number, origin: V3, dir: V3, pos: (v: V) => V3, best: RayHit | null): RayHit | null {
  // The same arithmetic as the vector helpers, written out on numbers: this runs for every triangle of a garment for every ray of its fitting.
  const [ox, oy, oz] = origin;
  const [dx, dy, dz] = dir;
  for (let k = from; k < to; k++) {
    const tri = tris[k];
    const p0 = pos(verts[tri[0]]);
    const p1 = pos(verts[tri[1]]);
    const p2 = pos(verts[tri[2]]);
    const e1x = p1[0] - p0[0];
    const e1y = p1[1] - p0[1];
    const e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0];
    const e2y = p2[1] - p0[1];
    const e2z = p2[2] - p0[2];
    const hx = dy * e2z - dz * e2y;
    const hy = dz * e2x - dx * e2z;
    const hz = dx * e2y - dy * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-12) continue;
    const sx = ox - p0[0];
    const sy = oy - p0[1];
    const sz = oz - p0[2];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (t > 0 && (!best || t < best.t)) best = { tri, t, bary: [1 - u - v, u, v] };
  }
  return best;
}

/** A vertex at a point inside a triangle, from its barycentric weights. */
export function inTriangle(mesh: GarmentMesh, tri: number[], [w0, w1, w2]: number[]): GarmentVert {
  const [A, B, C] = tri.map((i) => mesh.verts[i]);
  const ab = between(A, B, w1 / Math.max(1e-9, w0 + w1));
  return between(ab, C, w2);
}

/**
 * Smooth normals for `pos(vertex)`: every vertex at one spot gets the average of the faces round that spot, so copies made
 * for a sharp change of colour shade as one surface. Vertices marked `apart` (a turned-in edge) only average their own faces.
 */
export function smoothNormals(mesh: GarmentMesh, pos: (v: GarmentVert) => V3 = (v) => v.bind): V3[] {
  const key = (v: GarmentVert, i: number) => (v.apart ? `#${i}` : pos(v).map((c) => Math.round(c * 1e5)).join(','));
  const sums = new Map<string, V3>();
  for (const tri of mesh.tris) {
    const [a, b, c] = tri.map((i) => pos(mesh.verts[i]));
    const n = cross(sub(b, a), sub(c, a));
    const apart = tri.some((i) => mesh.verts[i].apart);
    for (const i of tri) {
      const v = mesh.verts[i];
      if (!!v.apart !== apart) continue;
      const k = key(v, i);
      sums.set(k, add(sums.get(k) ?? [0, 0, 0], n));
    }
  }
  return mesh.verts.map((v, i) => norm(sums.get(key(v, i)) ?? v.normal));
}

/**
 * Evens out how the mesh is skinned: each point's bone weights (and the skin map that goes with them, which is linear in them)
 * move part way towards the average of its neighbours', `passes` times. The body's weights change abruptly in places (over her
 * shoulder blade, between her back, shoulder and upper arm); a garment standing off the body there carries its offset in quite
 * different directions at neighbouring points once a joint bends, and creases. Points at one spot (copies made for a colour
 * change) are kept together. `where(v)` limits it, `amount` is how far each pass goes.
 */
export function smoothSkinning<M extends GarmentMesh>(mesh: M, passes = 3, amount = 0.5, where: (v: GarmentVert) => unknown = () => true): M {
  const key = (v: GarmentVert) => v.bind.map((c) => Math.round(c * 1e5)).join(',');
  const groups = new Map<string, number[]>();
  mesh.verts.forEach((v, i) => {
    const k = key(v);
    const group = groups.get(k);
    if (group) group.push(i);
    else groups.set(k, [i]);
  });
  const members = [...groups.values()];
  const gid = new Map<number, number>();
  members.forEach((m, g) => m.forEach((i) => gid.set(i, g)));
  const groupOf = (i: number): number => gid.get(i) ?? NaN; // every point is in a group
  const near = members.map(() => new Set<number>());
  for (const tri of mesh.tris) {
    for (const i of tri) for (const j of tri) if (groupOf(i) !== groupOf(j)) near[groupOf(i)].add(groupOf(j));
  }
  const first = members.map((m) => mesh.verts[m[0]]);
  let weights = first.map((v) => v.weights);
  let skins = first.map((v) => v.skin);
  for (let pass = 0; pass < passes; pass++) {
    const nextW: number[][][] = [];
    const nextS: number[][] = [];
    weights.forEach((w, g) => {
      const ns = [...near[g]];
      if (!ns.length || !where(first[g])) {
        nextW.push(w);
        nextS.push(skins[g]);
        return;
      }
      const sum = new Map<number, number>();
      for (const [b, x] of w) sum.set(b, (sum.get(b) ?? 0) + x * (1 - amount));
      const skin = skins[g].map((x) => x * (1 - amount));
      for (const n of ns) {
        for (const [b, x] of weights[n]) sum.set(b, (sum.get(b) ?? 0) + (x * amount) / ns.length);
        skins[n].forEach((x, k) => (skin[k] += (x * amount) / ns.length));
      }
      const top = [...sum].filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = top.reduce((t, [, x]) => t + x, 0) || 1;
      nextW.push(top.map(([b, x]) => [b, x / total]));
      nextS.push(skin);
    });
    weights = nextW;
    skins = nextS;
  }
  members.forEach((m, g) => {
    for (const i of m) {
      const v = mesh.verts[i];
      v.weights = weights[g];
      v.skin = skins[g];
      v.rest = applySkin(v.skin, v.bind);
    }
  });
  return mesh;
}

/**
 * Cloth bridges a hollow in her rather than following her into it. Each pass moves every point outwards along its normal, never in,
 * half way to where its neighbours' average would put it, so a hollow fills and nothing goes into her. Points on a line the garment
 * was cut along stay put, as do any `where(v)` leaves out. A body split at load (smoothBody.js) has twice the points along any line,
 * so it needs four times the passes for the same reach (evening out spreads with their root).
 */
/**
 * Cloth moved from `start` to `rest` (both a point a vertex, `rest` changed): any triangle turned from how it was cut has its
 * corners eased back towards where they were, halving the move each round, until none is (#1143).
 */
export function easeBackFolds(mesh: { tris: number[][] }, start: V3[], rest: V3[]): void {
  const facing = (P: V3[], t: number[]) => cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]));
  const was = mesh.tris.map((t) => facing(start, t));
  for (let round = 0; round < 12; round++) {
    const back = new Set<number>();
    mesh.tris.forEach((t, k) => {
      const n = facing(rest, t);
      // Turned past square: cloth on the inner side of a breast turns about a quarter as it is lifted on to the bridge, and is right.
      if (dot(n, was[k]) < -0.1 * Math.hypot(...n) * Math.hypot(...was[k])) for (const i of t) if (rest[i] !== start[i]) back.add(i);
    });
    if (!back.size) break;
    for (const i of back) rest[i] = round === 11 ? start[i] : add(start[i], scale(sub(rest[i], start[i]), 0.5));
  }
}

/**
 * Smooths out folds in cloth (#1143): a triangle that points against the triangles on two or more of its edges (the middle sheet of
 * a Z, where cloth pushed straight out from a tight hollow, such as the crease between a full breast and her arm, crossed itself)
 * has its corners eased towards their neighbours, a round at a time, until none does. Changes `mesh.verts`' rest and bind.
 */
export function unfold<V extends UnfoldVert>(
  mesh: { verts: V[], tris: number[][] }, { rounds = 80, stored = false, where = () => true }: { rounds?: number, stored?: boolean, where?: (v: V) => unknown } = {},
): void {
  // Standing (`rest`), or in her stored pose (`bind`, arms straight out), where her armpits and sides lie differently.
  const at = (v: V): V3 => {
    if (!stored) return v.rest;
    if (!v.bind) throw new TypeError('unfold: a point has no stored pose');
    return v.bind;
  };
  // Points at the same place (either side of a cut along a band) move as one, and are each other's neighbours' neighbours.
  const key = (p: V3) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)},${Math.round(p[2] * 1e5)}`;
  const groupOf = new Map<string, number>();
  const group = mesh.verts.map((v) => {
    const k = key(at(v));
    let g = groupOf.get(k);
    if (g === undefined) {
      g = groupOf.size;
      groupOf.set(k, g);
    }
    return g;
  });
  const n = groupOf.size;
  const members = Array.from({ length: n }, (): number[] => []);
  group.forEach((g, i) => members[g].push(i));
  // A point marked `held` stays where it is, and so does one on a hem (where a coat's skirt meets it is measured) or not `where`.
  const held = members.map((m) => m.some((i) => mesh.verts[i].held || mesh.verts[i].edge === 'hem' || !where(mesh.verts[i])));
  const pos = members.map((m) => at(mesh.verts[m[0]]));
  const tris = mesh.tris.map((t) => t.map((i) => group[i]));
  const near = Array.from({ length: n }, () => new Set<number>());
  for (const t of tris) for (const a of t) for (const b of t) if (a !== b) near[a].add(b);
  // Each triangle's neighbours across its edges, worked out once (points joined by place).
  const byEdge = new Map<number, number[]>();
  tris.forEach((t, k) => {
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3];
      const key = a < b ? a * n + b : b * n + a;
      const list = byEdge.get(key);
      if (list) list.push(k);
      else byEdge.set(key, [k]);
    }
  });
  const across = tris.map((t, k) => {
    const out: number[] = [];
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3];
      for (const u of byEdge.get(a < b ? a * n + b : b * n + a) ?? []) if (u !== k) out.push(u); // every edge of every triangle is listed
    }
    return out;
  });
  const normal = new Float32Array(tris.length * 3);
  const sliver = new Uint8Array(tris.length);
  const moved = new Set<number>();
  const byPoint = Array.from({ length: n }, (): number[] => []);
  tris.forEach((t, k) => t.forEach((g) => byPoint[g].push(k)));
  let dirty = tris.map((_, k) => k); // the triangles whose facing is worked out again this round: all at first, then those moved
  for (let round = 0; round < rounds; round++) {
    // Folded as facing.js's check sees it: pointing against the triangles on two or more of its edges, slivers (with no facing to
    // speak of) left out on both sides.
    for (const k of dirty) {
      const t = tris[k];
      const [p0, p1, p2] = t.map((g) => pos[g]);
      const e1 = sub(p1, p0), e2 = sub(p2, p0);
      const c = cross(e1, e2);
      const len = Math.hypot(...c);
      const longest = Math.max(dot(e1, e1), dot(e2, e2), dot(sub(p2, p1), sub(p2, p1)));
      sliver[k] = len < 1e-14 || len / 2 < 0.01 * longest ? 1 : 0;
      for (let j = 0; j < 3; j++) normal[k * 3 + j] = len > 0 ? c[j] / len : 0;
    }
    const bad = new Set<number>();
    for (let k = 0; k < tris.length; k++) {
      const t = tris[k];
      if (sliver[k]) continue;
      let against = 0;
      for (const u of across[k]) {
        if (sliver[u]) continue;
        if (normal[k * 3] * normal[u * 3] + normal[k * 3 + 1] * normal[u * 3 + 1] + normal[k * 3 + 2] * normal[u * 3 + 2] < 0) against++;
      }
      if (against >= 2) for (const g of t) bad.add(g);
    }
    if (!bad.size) break;
    // The folded points and a ring round them, each part way to its neighbours' middle: the folded ones alone swung back and forth.
    const work = new Set(bad);
    for (const g of bad) for (const h of near[g]) work.add(h);
    const next = new Map<number, V3>();
    for (const g of work) {
      if (held[g]) continue;
      const avg = [0, 0, 0];
      for (const h of near[g]) for (let k = 0; k < 3; k++) avg[k] += pos[h][k] / near[g].size;
      next.set(g, add(pos[g], scale(sub(avg, pos[g]), 0.6)));
    }
    for (const [g, p] of next) (pos[g] = p), moved.add(g);
    const again = new Set<number>();
    for (const g of next.keys()) for (const k of byPoint[g]) again.add(k);
    dirty = [...again];
  }
  for (const g of moved) {
    for (const i of members[g]) {
      const v = mesh.verts[i];
      if (stored) {
        v.bind = pos[g];
        v.rest = applySkin(v.skin, pos[g]);
      } else {
        v.rest = pos[g];
        v.bind = unskin(v.skin, pos[g]);
      }
    }
  }
}

export function drape(mesh: GarmentMesh, passes: number, where: (v: GarmentVert) => unknown = () => true): void {
  const near = mesh.verts.map(() => new Set<number>());
  for (const t of mesh.tris) for (const a of t) for (const b of t) if (a !== b) near[a].add(b);
  const free = mesh.verts.map((v) => !v.edge && where(v));
  const out = mesh.verts.map((v) => norm(applySkinDir(v.skin, v.normal)));
  const rest = mesh.verts.map((v) => v.rest);
  // Only the free points are worked, each pass, from where all of them were at its start (a bust drawn finely takes many passes).
  const moving: [number, number[]][] = [];
  for (let i = 0; i < rest.length; i++) if (free[i] && near[i].size) moving.push([i, [...near[i]]]);
  for (let pass = 0; pass < passes; pass++) {
    const next = moving.map(([i, around]) => {
      const r = rest[i];
      const avg = [0, 0, 0];
      for (const j of around) for (let k = 0; k < 3; k++) avg[k] += rest[j][k] / around.length;
      const d = dot(sub(avg, r), out[i]);
      return d > 0 ? add(r, scale(out[i], d * 0.5)) : r;
    });
    moving.forEach(([i], k) => (rest[i] = next[k]));
  }
  // Pushed out along their own normals, cloth over a breast's underside (facing down) and over her ribs below it (facing forward) met
  // and folded: eased back where it did (#1143).
  easeBackFolds(mesh, mesh.verts.map((v) => v.rest), rest);
  mesh.verts.forEach((v, i) => {
    if (rest[i] === v.rest) return;
    v.bind = unskin(v.skin, rest[i]);
    v.rest = rest[i];
  });
}
