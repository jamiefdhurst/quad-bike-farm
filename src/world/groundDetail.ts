// A detail layer along a road or track painted into the ground (#1447, #1471). The stone tracks, the drive and her track are painted into the
// ground's texture (`drawTrack` and `drawRoad` in groundTexture.ts), so the mud, the rain, the frost and the snow lie on them, but at the ground's
// resolution they read from the seat as a blurred band. Here a strip follows the ground along one, in a detail layer's material (`detailLayerMaterial`,
// kits/ground.ts) that lightens and darkens the ground's own paint, so all of that still shows through, and the marks that have to be sharp too (a
// repair's sealed seam, a stalk of straw) are laid over it in the same mesh, so they cost no draw call of their own.

import * as THREE from 'three';
import type { BuildContext } from './buildContext.ts';

/** A point down a road's middle: where it is, which way the road runs there, and how far along it is (m). */
export interface TrackPoint { x: number; z: number; tx: number; tz: number; s: number }
/** A road or track painted into the ground, as the road network has it: its half width and its samples along the middle. */
export interface PaintedRoad { halfWidth: number; samples: readonly TrackPoint[] }
/**
 * A mark laid sharp over the strip: triangles on the ground as [x, z] pairs, three points to a triangle, the shade it brings the ground to (rgb,
 * 1 leaving it as it is, up to 2), how much of the layer's texture shows through it (`texture`, none unless it says), and how far along the road it lies, for which strip it goes in and how it fades.
 */
export interface DetailMark { tris: number[]; shade: [number, number, number]; texture?: number; s: number }

/** How far the strip stands over the ground it follows: enough to stay over the drawn ground's own triangles, too little to see. */
export const LIFT = 0.04;
/** How far a mark stands over the strip's own height, so it is never under the ground where the strip spans a dip. */
const MARK_LIFT = 0.012;
/** A mark's longest edge (m): a longer one is cut into pieces, each laid at the ground's height, so the strip under its middle does not rise through
 *  it where the road is crowned or the ground bulges. A repair's fill, a fan of 1 to 2 m triangles, was hidden under the strip but for its seam (#1471). */
const MARK_STEP = 0.3;
/** Metres of road a strip mesh covers, so what is behind you is not drawn. */
const CHUNK = 40;
/** The longest step along a strip, so it follows the ground between the road's samples. */
const STEP = 1.5;
/** Points across a strip. */
const COLS = 9;
/** Metres over which the layer comes in from each end of a road, out of the ground's own paint. */
const ENDS = 3.5;

/** The road's points no more than `step` apart, each with its way along. */
export function stepsAlong(samples: readonly TrackPoint[], step: number): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    const tx = (b.x - a.x) / len;
    const tz = (b.z - a.z) / len;
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) out.push({ x: a.x + (b.x - a.x) * (k / n), z: a.z + (b.z - a.z) * (k / n), tx, tz, s: a.s + (b.s - a.s) * (k / n) });
  }
  const last = samples[samples.length - 1];
  if (last && out.length) out.push({ ...last, tx: out[out.length - 1].tx, tz: out[out.length - 1].tz });
  return out;
}

/** The point `across` m to the left of `p` (negative to the right), as `planTrack` reckons it. */
export const offset = (p: TrackPoint, across: number): { x: number, z: number } => ({ x: p.x - p.tz * across, z: p.z + p.tx * across });

/** How far along `road` the point (x, z) lies: its nearest sample's distance, and the way past it. */
export function alongOf(road: PaintedRoad, x: number, z: number): number {
  let best = road.samples[0];
  let d = Infinity;
  for (const p of road.samples) {
    const e = (x - p.x) ** 2 + (z - p.z) ** 2;
    if (e < d) { d = e; best = p; }
  }
  return best ? best.s + (x - best.x) * best.tx + (z - best.z) * best.tz : 0;
}

/** How a strip is laid: its width and its texture's length along (m), how far out its wheel lines are (where it comes in last at its ends), its meshes' name. */
/** A strip's shape; `keep(s, across)` is how much of the layer it keeps at a point (1 unless it says), where another piece of the layer takes over (the drive's mouth, tarmacTracks.ts). */
export interface StripShape { across: number; along: number; wheels: number; name: string; marks?: readonly DetailMark[]; keep?: (s: number, across: number) => number }

/**
 * The strip of the layer along `road`, a mesh every `CHUNK` m, following the ground from `ends[0]` to `ends[1]` m along it. Each point carries its
 * `fade` (in from either end) and its `mark` (1, 1, 1, 1 on the strip: the layer's own texture, unshaded); each mark of `shape.marks` goes into the
 * mesh of the stretch it lies in, with its shade and none of the texture.
 */
export function detailStrips(road: PaintedRoad, heights: BuildContext['heights'], material: THREE.Material, ends: [number, number], shape: StripShape): THREE.Mesh[] {
  const half = shape.across / 2;
  const pts = stepsAlong(road.samples, STEP);
  const first = Math.max(pts.length ? pts[0].s : 0, ends[0]);
  const last = Math.min(pts.length ? pts[pts.length - 1].s : 0, ends[1]);
  // Ragged, not ruled across: each line along the strip comes in its own distance further, the wheel lines furthest, where the earth is carried.
  const ragged = (c: number): number => { const v = Math.sin(c * 91.7 + 13.1) * 43758.5453; return (v - Math.floor(v)) * 1.6 + (Math.abs(Math.abs(c / (COLS - 1) * 2 - 1) * half - shape.wheels) < 0.4 ? 1.2 : 0); };
  /** 0 at either end of the road to 1 by `ENDS` m in, so it comes in out of the ground's own paint where it leaves the yard. */
  const fadeAt = (s: number, c: number): number => { const t = Math.max(0, Math.min(1, (s - first - ragged(c)) / ENDS, (last - s - ragged(c + 17)) / ENDS)); return t * t * (3 - 2 * t) * (shape.keep ? shape.keep(s, -half + (c / (COLS - 1)) * half * 2) : 1); }; // clamped before the curve: below 0 it climbs again, and lit the strip over the concrete in false colours
  /** The last of the strip's steps at or before `s` along (the first if none is). */
  const stepAt = (s: number): number => {
    let [lo, hi] = [0, pts.length - 1];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid].s > s) hi = mid; else lo = mid; }
    return lo;
  };
  /** The strip's fade at `s` along and `across`, as its points carry it between them, so a mark laid over it fades exactly as it does. */
  const fadeUnder = (s: number, across: number): number => {
    const cf = Math.max(0, Math.min(COLS - 1, (across / shape.across + 0.5) * (COLS - 1)));
    const c0 = Math.min(COLS - 2, Math.floor(cf));
    const lo = stepAt(s);
    const hi = Math.min(pts.length - 1, lo + 1);
    const u = Math.max(0, Math.min(1, (s - pts[lo].s) / Math.max(1e-6, pts[hi].s - pts[lo].s)));
    const row = (p: TrackPoint): number => fadeAt(p.s, c0) + (fadeAt(p.s, c0 + 1) - fadeAt(p.s, c0)) * (cf - c0);
    return row(pts[lo]) + (row(pts[hi]) - row(pts[lo])) * u;
  };
  const marks = shape.marks ?? [];
  const meshes: THREE.Mesh[] = [];
  for (let start = 0; start < pts.length - 1;) {
    let end = start + 1;
    while (end < pts.length - 1 && pts[end].s - pts[start].s < CHUNK) end++;
    const pos: number[] = [];
    const fades: number[] = [];
    const uvs: number[] = [];
    const shades: number[] = [];
    const idx: number[] = [];
    for (let i = start; i <= end; i++) {
      const p = pts[i];
      for (let c = 0; c < COLS; c++) {
        const t = c / (COLS - 1);
        const at = offset(p, -half + t * half * 2);
        pos.push(at.x, heights.heightAt(at.x, at.z) + LIFT, at.z);
        uvs.push(t, p.s / shape.along);
        fades.push(fadeAt(p.s, c));
        shades.push(1, 1, 1, 1);
        if (i > start && c < COLS - 1) {
          const a = (i - start - 1) * COLS + c;
          const b = (i - start) * COLS + c;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    const from = pts[start].s;
    const to = end === pts.length - 1 ? Infinity : pts[end].s;
    for (const m of marks) {
      if ((start > 0 && m.s < from) || m.s >= to) continue;
      // Each point takes the strip's own fade and its place across (so its side fades as the strip's does), not one for the whole mark: where
      // the two differed, the mark's correction overshot the strip's grain and a crack came out pale through a repair (round 11).
      // How far across the road a point lies from its middle, by the step nearest the mark along it.
      const k = stepAt(m.s);
      const near = k + 1 < pts.length && pts[k + 1].s - m.s < m.s - pts[k].s ? pts[k + 1] : pts[k];
      const points: number[] = [];
      for (let k = 0; k + 5 < m.tris.length; k += 6) for (const tri of cutUp(m.tris.slice(k, k + 6))) points.push(...tri);
      const at: Array<{ x: number, z: number, s: number, u: number, fade: number }> = [];
      for (let v = 0; v + 1 < points.length; v += 2) {
        const [x, z] = [points[v], points[v + 1]];
        const s = alongOf(road, x, z);
        const across = -(x - near.x) * near.tz + (z - near.z) * near.tx;
        at.push({ x, z, s, u: 0.5 + across / shape.across, fade: fadeUnder(s, across) });
      }
      if (!at.some((p) => p.fade > 0)) continue;
      for (const p of at) {
        idx.push(pos.length / 3);
        pos.push(p.x, heights.heightAt(p.x, p.z) + LIFT + MARK_LIFT, p.z);
        uvs.push(p.u, p.s / shape.along);
        fades.push(p.fade);
        shades.push(...m.shade, (m.texture ?? 0) - 1); // over the strip's own lift, so less 1 takes it back out (kits/detailLayer.ts)
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('fade', new THREE.Float32BufferAttribute(fades, 1));
    g.setAttribute('mark', new THREE.Float32BufferAttribute(shades, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.name = shape.name;
    m.userData.keep = true; // it follows the ground: merging would only bake what it is
    meshes.push(tiled(m));
    start = end;
  }
  return meshes;
}

/**
 * A mark's triangle [ax, az, bx, bz, cx, cz] cut into n * n equal pieces, none with an edge over `MARK_STEP`, each wound to face up as the strip's
 * own triangles are, whichever way the mark's points were given.
 */
export function cutUp(t: number[]): number[][] {
  const [ax, az, bx, bz, cx, cz] = t;
  const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0;
  const [p, q, r]: Array<[number, number]> = up ? [[ax, az], [bx, bz], [cx, cz]] : [[ax, az], [cx, cz], [bx, bz]];
  const n = Math.max(1, Math.ceil(Math.max(Math.hypot(q[0] - p[0], q[1] - p[1]), Math.hypot(r[0] - q[0], r[1] - q[1]), Math.hypot(p[0] - r[0], p[1] - r[1])) / MARK_STEP));
  /** The point i steps towards q and j towards r from p. */
  const at = (i: number, j: number): [number, number] => [p[0] + ((q[0] - p[0]) * i + (r[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * i + (r[1] - p[1]) * j) / n];
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; i + j < n; j++) {
      out.push([...at(i, j), ...at(i + 1, j), ...at(i, j + 1)]);
      if (i + j < n - 1) out.push([...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j + 1)]);
    }
  }
  return out;
}

/** Gives a mesh its bounds on the ground in `userData.tile`, as a tile of instances has them, for the draw distance to measure from. */
export function tiled<M extends THREE.Mesh>(mesh: M): M {
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox;
  if (b) mesh.userData.tile = { minX: b.min.x + mesh.position.x, maxX: b.max.x + mesh.position.x, minZ: b.min.z + mesh.position.z, maxZ: b.max.z + mesh.position.z };
  return mesh;
}

/**
 * The ground inside a convex `outline`, as triangles of the drawn ground's own (its 1 m squares, each split as the ground's finest tiles are, groundTiles.ts
 * `tileIndices`), those the outline crosses cut along it (#1595): every point lies on the drawn ground however steep it is, so a layer laid on it needs next
 * to no lift. For a patch that isn't a strip along a road: a heap. Points shared between triangles are one point, and every triangle faces up.
 */
export function groundPatch(outline: ReadonlyArray<{ x: number, z: number }>, heightAt: (x: number, z: number) => number): { points: Array<{ x: number, y: number, z: number }>; index: number[] } {
  type P = { x: number, y: number, z: number };
  const points: P[] = [];
  const index: number[] = [];
  const seen = new Map<string, number>();
  const put = (p: P): number => {
    const key = `${p.x.toFixed(4)},${p.z.toFixed(4)}`;
    const had = seen.get(key);
    if (had !== undefined) return had;
    points.push(p);
    seen.set(key, points.length - 1);
    return points.length - 1;
  };
  const turn = outline.reduce((t, a, i) => { const b = outline[(i + 1) % outline.length]; return t + a.x * b.z - b.x * a.z; }, 0) > 0 ? 1 : -1;
  /** What of `poly` is inside the outline: it is cut by each of the outline's sides in turn. */
  const cut = (poly: P[]): P[] => {
    let now = poly;
    for (let i = 0; i < outline.length && now.length; i++) {
      const a = outline[i];
      const b = outline[(i + 1) % outline.length];
      const inside = (p: P): number => turn * ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x));
      const next: P[] = [];
      now.forEach((p, k) => {
        const q = now[(k + 1) % now.length];
        const [dp, dq] = [inside(p), inside(q)];
        if (dp >= 0) next.push(p);
        if (dp >= 0 !== dq >= 0) { const t = dp / (dp - dq); next.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t }); }
      });
      now = next;
    }
    return now;
  };
  const xs = outline.map((p) => p.x);
  const zs = outline.map((p) => p.z);
  const at = (x: number, z: number): P => ({ x, y: heightAt(x, z), z });
  for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) {
    for (let z = Math.floor(Math.min(...zs)); z < Math.max(...zs); z++) {
      const [a, b, c, d] = [at(x, z), at(x, z + 1), at(x + 1, z), at(x + 1, z + 1)];
      for (const tri of [[a, b, c], [c, b, d]]) {
        const ids = cut(tri).map(put).filter((id, k, all) => id !== all[(k + 1) % all.length]);
        for (let k = 1; k + 1 < ids.length; k++) index.push(ids[0], ids[k], ids[k + 1]);
      }
    }
  }
  return { points, index };
}
