// The lane's bridge over the brook at Nether Thornby (#1724): one low segmental arch of stone, a wall a side in one plane from the brook's bed to its
// coping, and the barrel between them open at both ends, so the brook runs through it. Every stone is laid, not painted: a wall is a face mapped
// (along, up, out) into the world and cut into cells in courses, and each cell is one stone standing out of its joints. The road over it is the
// ground's own, which has no channel across the lane (brook.ts); beside each wall the drawn ground is cut away (`BRIDGE_CUT`, terrain.ts) and the
// bank runs level on to the wall in its place (`bridgeBank`, in the ground's own material). All numbers are metres. The road and the walls run along z, the brook (askew) along x.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATLAS, rockGeometry, strip } from './kits/nature.ts';
import type { StoneShape } from './kits/nature.ts';
import { LANE_BRIDGE, LANE_BRIDGE_WALL, bridgePier } from './brook.ts';
import type { BridgeSpan } from './brook.ts';
import { seeded } from './propStreams.ts';
import type { Random } from '../core/saveData.ts';

/** The strip of ground not drawn beside each wall: from `from` to `to` m out from the lane's middle, `along` m either side of the arch's line (the whole of the channel there). */
export const BRIDGE_CUT = { from: 3, to: 4, along: 4.4 } as const;
export { LANE_BRIDGE_WALL };

/** How far the brook's bed is under its water at the bridge. */
export const BRIDGE_BED = 0.32;
/** How far over the brook the last flood stood, and how much higher or lower one stone took its mark than the next. */
const FLOOD = { high: 0.54, ragged: 0.06 } as const;
/** How far over the road the coping's flat foot is (under the wall's own `high`), and how deep the mortar it is bedded in. */
export const COPING = { foot: LANE_BRIDGE_WALL.high - 0.055, bed: 0.045 } as const;

type V3 = readonly [number, number, number];
type Shade = readonly [number, number, number];
/** A face of the bridge: metres along it, up it and out of it to a point in the world. */
type Face = (u: number, v: number, out: number) => V3;
/** Where on a stone a point is: on its face, down in the joint round it, or on the ledge its top edge makes, where the moss gets its hold. */
type Where = 'face' | 'joint' | 'ledge';
/** The colour of a stone at a point: `stone` its own. */
type Tint = (at: V3, stone: Shade, where: Where) => Shade;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix3 = (a: Shade, b: Shade, k: number): Shade => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A corner of a flat piece, its normal and its place on the texture. */
interface Corner { p: V3; n: V3; uv: readonly [number, number] }
/** Lines to cut a stone's face along, so a mark can fade over a part of it: the height of a point, and the heights to cut at. */
interface Cuts { height: (p: V3) => number; at: readonly number[] }
/** A mark of one stone's own (a flood's, a tyre's): the lines its face is cut along to carry it, and its colours. */
interface Marks { cuts: readonly Cuts[]; tint: Tint }
/** How a stone is laid: see `Stones.lay`. */
interface Lay { proud?: number; even?: boolean; joint?: number; rough?: number; own?: Shade; marks?: Marks }

/** A flat piece cut in two along the line at height `at`: what is under it and what is over it. */
function cutAt(piece: readonly Corner[], height: Cuts['height'], at: number): Corner[][] {
  const [under, over]: [Corner[], Corner[]] = [[], []];
  piece.forEach((a, i) => {
    const b = piece[(i + 1) % piece.length] ?? a;
    const [ha, hb] = [height(a.p) - at, height(b.p) - at];
    (ha < 0 ? under : over).push(a);
    if (ha < 0 === hb < 0) return;
    const k = ha / (ha - hb);
    const c: Corner = { p: mix3(a.p, b.p, k), n: unit(mix3(a.n, b.n, k)), uv: [a.uv[0] + (b.uv[0] - a.uv[0]) * k, a.uv[1] + (b.uv[1] - a.uv[1]) * k] };
    under.push(c);
    over.push(c);
  });
  return [under, over].filter((q) => q.length > 2);
}

/** A face's stones as they are laid. */
class Stones {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly random: Random;
  /** A corner of every stone as it was laid, down in the joint: where a fern can take root. */
  readonly joints: V3[] = [];
  constructor(random: Random) { this.random = random; }

  /** One flat or curved patch, wound to face the way its normals do. */
  patch(points: readonly V3[], normals: readonly V3[], shades: readonly Shade[], uvs: ReadonlyArray<readonly [number, number]>): void {
    for (let i = 1; i + 1 < points.length; i++) {
      const [a, b, c] = [points[0], points[i], points[i + 1]];
      if (!a || !b || !c) continue;
      const n = cross(sub(b, a), sub(c, a));
      if (Math.hypot(...n) < 1e-9) continue;
      const order = dot(n, normals[0] ?? n) + dot(n, normals[i] ?? n) >= 0 ? [0, i, i + 1] : [0, i + 1, i];
      for (const k of order) {
        this.pos.push(...(points[k] ?? a));
        this.nrm.push(...(normals[k] ?? n));
        this.col.push(...(shades[k] ?? [1, 1, 1]));
        this.uv.push(...(uvs[k] ?? [0, 0]));
      }
    }
  }

  /** A stone's own colour: greys and buffs, now and then an iron-stained or a dark one. */
  shade(): Shade {
    const k = 0.72 + this.random() * 0.42;
    const r = this.random();
    return r < 0.12 ? [k * 1.12, k * 0.93, k * 0.72] : r < 0.24 ? [k * 0.72, k * 0.74, k * 0.76] : [k * 1.04, k, k * (0.86 + this.random() * 0.1)];
  }

  /**
   * One stone filling the cell `cell` ([u, v] round it) of `face`: its face `proud` m out, drawn in a little from the joint all round and unevenly, so
   * no two are alike, and its edges falling back to the joint, which its neighbours share, so there is no gap between them. Ten triangles, and more
   * where `cuts` cross its face. Its underside is always there: it slants back to the joint, so it is seen from in front and not only from below.
   */
  lay(face: Face, cell: ReadonlyArray<readonly [number, number]>, tint: Tint, { proud = 0.035, even = false, joint = 0.02, rough = 0.045, own = this.shade(), marks }: Lay = {}): void {
    const paint = marks?.tint ?? tint;
    const mu = cell.reduce((s, c) => s + c[0], 0) / cell.length;
    const mv = cell.reduce((s, c) => s + c[1], 0) / cell.length;
    const loose = even ? 0.06 : 0.6; // a dressed stone stands level with its neighbours, a rough one as it came
    const lift = proud * (1 + (this.random() - 0.5) * loose);
    const inner = cell.map(([u, v]) => {
      const [du, dv] = [mu - u, mv - v];
      const l = Math.hypot(du, dv) || 1;
      const [a, b] = [Math.min(0.42, (0.016 + this.random() * rough) * 1.4 / l), Math.min(0.42, (0.016 + this.random() * rough) * 1.4 / l)];
      return [u + du * a, v + dv * b] as const;
    });
    // Its foot runs a little way in behind its neighbours', as a wall along uneven ground bends between one stone and the next.
    const foot = cell.map(([u, v]) => face(u + Math.sign(u - mu) * 0.014, v + Math.sign(v - mv) * 0.014, -joint));
    const top = inner.map(([u, v]) => face(u, v, lift * (1 + (this.random() - 0.5) * loose * 0.5)));
    if (cell[0]) this.joints.push(face(cell[0][0], cell[0][1], 0.01));
    const mid = face(mu, mv, 0);
    const n = unit(sub(face(mu, mv, 1), mid));
    // The normals lean out towards the edges, so a stone catches the light as a rounded one does.
    const lean = (p: V3, by: number): V3 => {
      const d = sub(p, mid);
      const flat = unit(sub(d, [n[0] * dot(d, n), n[1] * dot(d, n), n[2] * dot(d, n)]));
      return unit([n[0] + flat[0] * by, n[1] + flat[1] * by, n[2] + flat[2] * by]);
    };
    const [ou, ov] = [this.random(), this.random()];
    const at = ([u, v]: readonly [number, number]): readonly [number, number] => [ou + u * 1.1, ov + v * 1.1];
    // An edge runs back into the wall, so its texture runs on past the joint by as far as the edge is deep, or one that stands far out, as the string course does, draws it out.
    const past = (k: number): readonly [number, number] => {
      const [c, i, p, q] = [cell[k] ?? [0, 0], inner[k] ?? [0, 0], foot[k] ?? mid, top[k] ?? mid];
      const [du, dv] = [c[0] - i[0], c[1] - i[1]];
      const by = Math.hypot(...sub(p, q)) / (Math.hypot(du, dv) || 1);
      return [i[0] + du * by, i[1] + dv * by];
    };
    const tops = top.map((p) => paint(p, own, 'face'));
    let pieces: Corner[][] = [top.map((p, i): Corner => ({ p, n: lean(p, 0.22), uv: at(inner[i] ?? [mu, mv]) }))];
    for (const { height, at: lines } of marks?.cuts ?? []) for (const line of lines) pieces = pieces.flatMap((q) => cutAt(q, height, line));
    for (const q of pieces) this.patch(q.map((c) => c.p), q.map((c) => c.n), pieces.length > 1 ? q.map((c) => paint(c.p, own, 'face')) : tops, q.map((c) => c.uv));
    for (let i = 0; i < cell.length; i++) {
      const j = (i + 1) % cell.length;
      const [a, b, c, d] = [foot[i], foot[j], top[j], top[i]];
      const [ca, cb, cc, cd] = [cell[i], cell[j], inner[j], inner[i]];
      if (!a || !b || !c || !d || !ca || !cb || !cc || !cd) continue;
      const ledge = ca[1] > mv && cb[1] > mv; // the stone's top edge
      this.patch([a, b, c, d], [lean(a, 0.8), lean(b, 0.8), lean(c, 0.4), lean(d, 0.4)], [paint(a, own, ledge ? 'ledge' : 'joint'), paint(b, own, ledge ? 'ledge' : 'joint'), paint(c, own, ledge ? 'ledge' : 'face'), paint(d, own, ledge ? 'ledge' : 'face')], [at(past(i)), at(past(j)), at(cc), at(cd)]);
    }
  }

  /**
   * A whole squared stone between the corners `lo` and `hi`, its edges worn off by `worn` all round, so its sides meet at every corner: a pier's quoins.
   * `skip` leaves out a side or an end nobody sees, by its axis and sign ('x-' is the side to the west, 'y-' its foot).
   */
  block(lo: V3, hi: V3, tint: Tint, { worn = 0.016, own = this.shade(), skip = ['y-', 'y+'] }: { worn?: number, own?: Shade, skip?: readonly string[] } = {}): void {
    const [ou, ov] = [this.random(), this.random()];
    const names = ['x', 'y', 'z'] as const;
    const signs = [-1, 1] as const;
    // Each corner is three points, one on each of the sides that meet there, a little off from true.
    const off = new Map<string, number>();
    const at = (axis: number, c: V3): Corner => {
      const key = c.join();
      if (!off.has(key)) off.set(key, worn * (0.75 + this.random() * 0.6));
      const w = off.get(key) ?? worn;
      const p = c.map((e, k) => (e < 0 ? lo[k] ?? 0 : hi[k] ?? 0) - (k === axis ? 0 : e * w));
      const n = unit([(c[0] * (axis === 0 ? 1 : 0.16)), (c[1] * (axis === 1 ? 1 : 0.16)), (c[2] * (axis === 2 ? 1 : 0.16))]);
      const [x = 0, y = 0, z = 0] = p;
      return { p: [x, y, z], n, uv: [ou + (axis === 0 ? z : x) * 1.1, ov + (axis === 1 ? z : y) * 1.1] };
    };
    const corner = (axis: number, e: number, other: number, f: number, third: number, g: number): V3 => {
      const c = [0, 0, 0];
      [c[axis], c[other], c[third]] = [e, f, g];
      return [c[0] ?? 0, c[1] ?? 0, c[2] ?? 0];
    };
    const draw = (q: readonly Corner[]): void => this.patch(q.map((c) => c.p), q.map((c) => c.n), q.map((c) => tint(c.p, own, 'face')), q.map((c) => c.uv));
    for (const axis of [0, 1, 2]) {
      const [other, third] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const e of signs) {
        if (!skip.includes(`${names[axis] ?? 'x'}${e < 0 ? '-' : '+'}`)) draw([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([f = 1, g = 1]) => at(axis, corner(axis, e, other, f, third, g))));
        // The worn edge between this side and the next one round.
        for (const f of signs) {
          const [a, b] = [corner(axis, e, other, f, third, -1), corner(axis, e, other, f, third, 1)];
          draw([at(axis, a), at(axis, b), at(other, b), at(other, a)]);
        }
      }
    }
    for (const x of signs) for (const y of signs) for (const z of signs) draw([0, 1, 2].map((axis) => at(axis, [x, y, z])));
  }

  /**
   * A course from `v0` to `v1`, between the ends `from` and `to` (each `u` at its foot and its top), in stones `least` to `most` m long, some of them
   * two thin ones on their beds (`split`, the share of them). `keep` leaves out a stone nobody could see, `stretch` lays
   * them longer in places and `marks` gives the one between two places its own marks, if it has any.
   */
  course(face: Face, [v0, v1]: readonly [number, number], from: readonly [number, number], to: readonly [number, number], tint: Tint, { least = 0.22, most = 0.6, proud = 0.035, even = false, rough = 0.045, split = 0.3, keep = () => true, stretch = () => 1, marks = () => undefined, own }: {
    least?: number, most?: number, proud?: number, even?: boolean, rough?: number, split?: number, keep?: (u: number, v: number) => boolean,
    stretch?: (u: number) => number, marks?: (from: number, to: number) => Marks | undefined, own?: () => Shade,
  } = {}): void {
    if ((to[0] + to[1] - from[0] - from[1]) / 2 < 0.05) return;
    // The joints are upright between the ends: only the first stone and the last are cut to a slant, against the back of the arch's ring.
    const [first, last] = [Math.max(from[0], from[1]), Math.min(to[0], to[1])];
    const ends: Array<readonly [number, number]> = [from];
    for (let u = first; ;) {
      u += (least + this.random() * (most - least)) * stretch(u);
      if (u > last - least * 0.7) break;
      ends.push([u, u]);
    }
    ends.push(to);
    for (let i = 0; i + 1 < ends.length; i++) {
      const [a, b] = [ends[i] ?? from, ends[i + 1] ?? to];
      const bed = v1 - v0 > 0.16 && this.random() < split ? 0.38 + this.random() * 0.24 : 0;
      const at = (a[1] + b[1]) / 2;
      if (![a[1], at, b[1]].some((u) => keep(u, v1))) continue; // a long one can show at one end alone
      const half = (t: readonly [number, number], k: number): number => t[0] + (t[1] - t[0]) * k;
      const rows: ReadonlyArray<readonly [number, number]> = bed ? [[0, bed], [bed, 1]] : [[0, 1]];
      for (const [lo, hi] of rows) {
        const [y0, y1] = [v0 + (v1 - v0) * lo, v0 + (v1 - v0) * hi];
        this.lay(face, [[half(a, lo), y0], [half(b, lo), y0], [half(b, hi), y1], [half(a, hi), y1]], tint, { proud, even, rough, own: own?.(), marks: marks(a[1], b[1]) });
      }
    }
  }

  /** A rock from the nature kit, tinted as the stones round it are, without what of it is under the ground at `buried`. */
  rock(geo: THREE.BufferGeometry, tint: Tint, buried: (x: number, z: number) => number): void {
    const g = geo.toNonIndexed();
    const [p, n, c] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('color')];
    for (let i = 0; i < p.count; i++) {
      const t = i - (i % 3);
      if ([t, t + 1, t + 2].every((k) => p.getY(k) < buried(p.getX(k), p.getZ(k)))) continue;
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      // Broken stone is a little flatter-faced than its smooth normals say, and each face takes the texture square on from the side it looks to, so none smears.
      const at = (k: number): V3 => [p.getX(k), p.getY(k), p.getZ(k)];
      const flat = unit(cross(sub(at(t + 1), at(t)), sub(at(t + 2), at(t))));
      this.nrm.push(...unit([n.getX(i) + flat[0] * 0.35, n.getY(i) + flat[1] * 0.35, n.getZ(i) + flat[2] * 0.35]));
      const [ax, ay, az] = flat.map(Math.abs);
      const [x, y, z] = at(i);
      const uv = (ay ?? 0) >= (ax ?? 0) && (ay ?? 0) >= (az ?? 0) ? [x, z] : (ax ?? 0) >= (az ?? 0) ? [z, y] : [x, y];
      this.uv.push((uv[0] ?? 0) * 1.4, (uv[1] ?? 0) * 1.4);
      this.col.push(...tint([p.getX(i), p.getY(i), p.getZ(i)], [c.getX(i), c.getY(i), c.getZ(i)], 'face'));
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** A rock of the nature kit's, a metre or so across, broken rougher: ledges and hollows a hand across worked into it, so a small one isn't smooth. */
function roughRock(random: Random, shape: StoneShape): THREE.BufferGeometry {
  const g = rockGeometry(random, 2, shape);
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const by = random() * 9;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const beds = Math.sin(y * 21 + 2 * Math.sin(x * 5 + by)) * 0.022;
    const d = beds + 0.03 * Math.sin(x * 13 + by) * Math.sin(z * 11 - by) + 0.018 * Math.sin(x * 23 - z * 19 + y * 17);
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}

/** Courses of a wall up from `from` to `to`, each `least` to `most` m deep. */
function courses(random: Random, from: number, to: number, least = 0.14, most = 0.23): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  let v = from;
  while (to - v > most + least) {
    const next = v + least + random() * (most - least);
    out.push([v, next]);
    v = next;
  }
  const mid = to - v > most ? (v + to) / 2 : to;
  out.push([v, mid]);
  if (mid < to) out.push([mid, to]);
  return out;
}

/** What the bridge is built from: its place, the brook's middle at the lane (`z0`), the water's height there and along it, and the ground's height, to the ground's own 1 m lines. */
export interface LaneBridgePlan { span: BridgeSpan; z0: number; level: number; heightAt(x: number, z: number): number; levelAt(x: number): number }
/** The bridge's geometry: its stones (`fieldStoneMaterial`), its plants (`plantMaterial`) and the core and bed behind them (rubble). */
export interface LaneBridgeParts { stones: THREE.BufferGeometry; plants: THREE.BufferGeometry; core: THREE.BufferGeometry }

/** The ground as it is drawn: straight between the heights at every metre. */
const drawnGround = (heightAt: (x: number, z: number) => number) => (x: number, z: number): number => {
  const [x0, z0] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [x - x0, z - z0];
  const row = (xx: number): number => heightAt(xx, z0) * (1 - fz) + heightAt(xx, z0 + 1) * fz;
  return fx < 1e-6 ? row(x0) : row(x0) * (1 - fx) + row(x0 + 1) * fx;
};

/**
 * How high the bank is `v` m out from the lane's middle on the side `s`, `u` m along from the arch's line, in the metre that isn't drawn (`BRIDGE_CUT`): level
 * across from the drawn ground's edge, so the turf simply meets the stone, rising to the road's verge at the ends of the cut, and running in level with the bed
 * in the arch's mouth, so the brook's bed is one from the drawn ground's to the arch's own.
 */
function bankAt(span: BridgeSpan, ground: (x: number, z: number) => number, bed: number, s: number, v: number, z: number): number {
  const x = span.x + s * v;
  const u = Math.abs(z - span.z - span.slope * (x - span.x));
  const flat = ground(span.x + s * BRIDGE_CUT.to, z);
  const mouth = (1 - smooth(span.open + 0.05, span.open + 0.3, u)) * (1 - smooth(span.face, BRIDGE_CUT.to - 0.1, v));
  const y = flat + (v < BRIDGE_CUT.to ? (ground(x, z) - flat) * smooth(3.2, BRIDGE_CUT.along, u) : 0);
  return y + (bed - y) * mouth;
}

/** The way the drawn ground faces on the metre line `x`: its tile's own normals (`tileMeshData`), and straight between them from one metre to the next, so the bank shades as one with it. */
function edgeNormal(heightAt: (x: number, z: number) => number, x: number, z: number): V3 {
  const at = (zz: number): V3 => unit([heightAt(x - 1, zz) - heightAt(x + 1, zz), 2, heightAt(x, zz - 1) - heightAt(x, zz + 1)]);
  const z0 = Math.floor(z);
  return z - z0 < 1e-6 ? at(z0) : mix3(at(z0), at(z0 + 1), z - z0);
}

/** That bank as the ground draws it, in its own material (terrain.ts), shaded as the drawn ground's edge is and running a little way in under it. `tint` is the ground's grey. */
export function bridgeBank(span: BridgeSpan, heightAt: (x: number, z: number) => number, bed: number, tint: (x: number, z: number) => number): THREE.BufferGeometry {
  const ground = drawnGround(heightAt);
  const [pos, nrm, col, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  const across = [BRIDGE_CUT.to + 0.15, BRIDGE_CUT.to, 3.8, 3.6, span.face - 0.06];
  let first = 0;
  for (const s of [-1, 1]) {
    const middle = (v: number): number => span.z + span.slope * s * v;
    // A row on every half metre of the ground's own lines, so its edge lies along the ground's with no crack, and one along each end of the cut.
    const [from, to] = [Math.ceil(2 * (middle(4) - BRIDGE_CUT.along + 0.25)) / 2, Math.floor(2 * (middle(4) + BRIDGE_CUT.along - 0.25)) / 2];
    const rows: Array<(v: number) => number> = [(v) => middle(v) - BRIDGE_CUT.along];
    for (let z = from; z <= to; z += 0.5) rows.push(() => z);
    rows.push((v) => middle(v) + BRIDGE_CUT.along);
    for (const row of rows) for (const v of across) {
      const [x, z, edge] = [span.x + s * v, row(v), span.x + s * BRIDGE_CUT.to];
      pos.push(x, v > BRIDGE_CUT.to ? ground(x, z) - 0.04 : bankAt(span, ground, bed, s, v, z), z);
      nrm.push(...edgeNormal(heightAt, edge, z));
      col.push(...Array.from({ length: 3 }, () => tint(x, z)));
    }
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < across.length; k++) {
      const a = first + i * across.length + k;
      const [b, c, d] = [a + 1, a + across.length + 1, a + across.length];
      index.push(...(s > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
    }
    first += rows.length * across.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}

export function laneBridgeParts({ span, z0, level, heightAt, levelAt }: LaneBridgePlan, random: Random): LaneBridgeParts {
  const W = LANE_BRIDGE_WALL;
  const ground = drawnGround(heightAt);
  const stones = new Stones(random);
  const core = new Stones(random);
  const { x: laneX, face: outer, inner, open, spring, crown } = span;
  const rise = crown - spring;
  const radius = (open * open + rise * rise) / (2 * rise);
  const middle = crown - radius; // the height of the arch's centre
  const sweep = Math.asin(open / radius); // the arch's half angle
  const archZ = (x: number): number => span.z + span.slope * (x - laneX);
  const bed = level - BRIDGE_BED;

  // What the water does to the stones. Under the line the last flood left they are silted green-brown, darker and slimier down to the water, with streaks run
  // down from the line; over it they are clean but for the moss, soft and yellow-green in the joints and along the ledges and a little way on to the faces.
  // Each stone took the flood's mark at its own height, and it fades over a hand's width, so no line runs along the wall.
  const mossy = (p: V3): number => 0.5 + 0.3 * Math.sin(p[2] * 2.7 + p[1] * 3.1 + p[0]) + 0.28 * Math.sin(p[2] * 7.3 + p[1] * 9 - p[0] * 2);
  const flooded = (line: number): Tint => (at, own, where) => {
    const h = at[1] - level;
    const under = 1 - smooth(line - 0.05, line + 0.02, h);
    const run = Math.max(0, Math.sin(at[2] * 23 + at[0] * 17) * 0.6 + Math.sin(at[2] * 41 + 2) * 0.4) * smooth(0.08, line - 0.05, h); // the drips under the line
    const silt = mix3(mix3([0.2, 0.21, 0.085], [0.47, 0.43, 0.25], smooth(0.12, line, h)), [0.15, 0.17, 0.08], run * 0.55);
    const slimed = mix3(silt, [0.105, 0.13, 0.065], (1 - smooth(0, 0.24, h)) * 0.8);
    const scum = Math.max(0, 1 - Math.abs(h - line + 0.03) / 0.045) * 0.4; // a faint pale tide mark at its edge
    const wet = mix3(mix3(own, slimed, 0.78 * under), [0.78, 0.72, 0.52], scum);
    const c: Shade = where === 'joint' ? [wet[0] * 0.55, wet[1] * 0.53, wet[2] * 0.47] : wet;
    const hold = mossy(at) * (1 - smooth(1, 2.3, h)) + (where === 'face' ? -0.22 : where === 'ledge' ? 0.12 : 0.18);
    const moss = smooth(0.42, 0.74, hold) * smooth(line - 0.2, line + 0.08, h) * (where === 'face' ? 0.7 : 0.9);
    return mix3(c, [0.6, 0.72, 0.19], moss);
  };
  const damp = flooded(FLOOD.high);
  /** A stone's own flood mark, if the line crosses it between the heights `lo` and `hi`: cut across for the fade and, on the walls' faces (`drips`), down for the streaks. */
  const tide = (lo: number, hi: number, drips?: readonly number[], shade: (tint: Tint) => Tint = (t) => t): Marks | undefined => {
    const line = FLOOD.high + (random() - 0.5) * 2 * FLOOD.ragged;
    if (lo - level > line + 0.03 || hi - level < line - 0.16) return undefined;
    const cuts: Cuts[] = [{ height: (p) => p[1] - level, at: [line - 0.15, line - 0.04, line + 0.02] }];
    if (drips) cuts.push({ height: (p) => p[2], at: drips });
    return { cuts, tint: shade(flooded(line)) };
  };
  const dark = (tint: Tint, k: (at: V3) => number): Tint => (at, own, where) => {
    const c = tint(at, own, where);
    const f = k(at);
    return [c[0] * f, c[1] * f, c[2] * f];
  };

  // Under the arch, damp and dark in its middle, never black.
  const deep = (p: V3): number => 0.64 + 0.3 * smooth(1.4, outer, Math.abs(p[0] - laneX));
  const soaked = dark(damp, deep);

  const splay = (z: number): number => W.splay * smooth(W.bend, W.reach, Math.abs(z - z0));
  for (const s of [-1, 1]) {
    const road = (z: number): number => heightAt(laneX + s * (inner - 0.1), z);
    const out: Face = (z, v, o) => [laneX + s * (outer + splay(z) + o), road(z) + v, z];
    const into: Face = (z, v, o) => [laneX + s * (inner + splay(z) - o), road(z) + v, z];
    const [n, f] = [z0 - W.reach + 0.12, z0 + W.reach - 0.12]; // well into the piers, which stand proud of its string course
    const c = archZ(laneX + s * outer);

    // How far from the arch's middle the wall's own stones stop at a height: the back of the ring over the springing, the jamb's quoins under it.
    const back = radius + W.ring;
    const ring = (y: number): number => (y >= middle + back ? 0 : y >= spring ? Math.sqrt(back * back - (y - middle) ** 2) : open + W.ring) - 0.1; // well in under the ring, which stands proud over their ends
    // Where along the wall that is for a course `v` over the road, which slopes, on either side of the arch.
    const stop = (v: number, e: number): number => {
      let z = c;
      for (let i = 0; i < 12; i++) z = c + e * Math.max(0, ring(road(z) + v));
      return z;
    };
    const seen = (z: number, v: number): boolean => road(z) + v > Math.min(ground(laneX + s * (outer + 0.05), z), ground(laneX + s * 4, z)) - 0.12;
    // Longer, plainer stones away from the arch.
    const far = (z: number): number => 1 + 0.75 * smooth(1.5, 2.8, Math.abs(z - c));
    for (const [v0, v1] of courses(random, bed - 0.15 - road(c), -0.03, 0.15, 0.25)) {
      const laid = { keep: seen, stretch: far, split: 0.24, marks: (a: number, b: number) => tide(road(a) + v0, road(b) + v1, Array.from({ length: 1 + Math.floor((b - a) / 0.13) }, (_, i) => a + 0.07 + i * 0.13)) };
      // Over the ring's crown a course runs on across it, its foot behind the ring, or the two sides would leave a chink between them there.
      if (ring(road(c) + v1) <= 0) {
        stones.course(out, [v0, v1], [n, n], [f, f], damp, laid);
        continue;
      }
      stones.course(out, [v0, v1], [n, n], [stop(v0, -1), stop(v1, -1)], damp, laid);
      stones.course(out, [v0, v1], [stop(v0, 1), stop(v1, 1)], [f, f], damp, laid);
    }
    // The string course at the road's level, then the parapet's outer face over it.
    stones.course(out, [-0.03, 0.1], [n, n], [f, f], damp, { least: 0.55, most: 0.95, proud: 0.105, even: true, rough: 0.02, own: () => [1.3 + random() * 0.1, 1.24, 1.1] });
    for (const row of courses(random, 0.1, COPING.foot - COPING.bed / 2, 0.16, 0.25)) stones.course(out, row, [n, n], [f, f], damp, { least: 0.26, most: 0.68, stretch: far, split: 0.14 });
    // The parapet's face to the road: mud thrown up its foot by the tyres, and here and there the rubber one has left rubbing along it at its own height:
    // a long thin smear, soft at its edges and broken where the wall falls away, and nothing but colour.
    const over = (p: V3): number => p[1] - road(p[2]);
    const smears = [{ at: 0.37, half: 0.085, dark: 0.74, by: 0 }] as const; // broad and soft: a thin one reads as a crack
    const rubbed = (zz: number, by: number): number => smooth(0.2, 0.75, Math.sin(zz * 1.05 + s * 2 + by)) * smooth(-0.95, -0.1, Math.sin(zz * 5.1 + by * 7 + s));
    const splashed: Tint = (p, own, where) => {
      const h = over(p);
      const spat = (1 - smooth(0.03, 0.27 + 0.13 * Math.sin(p[2] * 3.7 + s) + 0.06 * Math.sin(p[2] * 9.1), h)) * 0.85;
      const base: Shade = where === 'face' ? own : [own[0] * 0.55, own[1] * 0.54, own[2] * 0.48];
      const rubber = where === 'face' ? smears.reduce((most, m) => Math.max(most, m.dark * rubbed(p[2], m.by) * clamp01(1 - Math.abs(h - m.at) / m.half)), 0) : 0;
      return mix3(mix3(base, [0.37, 0.27, 0.165], spat), [0.1, 0.096, 0.092], rubber);
    };
    const tyred = (a: number, b: number, lo: number, hi: number): Marks | undefined => {
      const along = Array.from({ length: Math.floor((b - a) / 0.24) }, (_, i) => a + 0.24 * (i + 1));
      const mine = smears.filter((m) => m.at + m.half > lo && m.at - m.half < hi && [a, ...along, b].some((zz) => rubbed(zz, m.by) > 0.05));
      return mine.length ? { cuts: [{ height: over, at: mine.flatMap((m) => [m.at - m.half, m.at, m.at + m.half]) }, { height: (p) => p[2], at: along }], tint: splashed } : undefined;
    };
    for (const row of courses(random, -0.12, COPING.foot - COPING.bed / 2, 0.17, 0.27)) {
      stones.course(into, row, [n, n], [f, f], splashed, { stretch: () => 1.55, split: 0.16, marks: (a, b) => tyred(a, b, row[0], row[1]) });
    }
    // Mud and grit washed to its foot, thick against the stones and thinning over the verge to the tarmac's edge, wider here and narrower there, its edge going
    // into the ground and not lying on it.
    const washed = (zz: number): { row: V3[], shade: Shade[], uv: Array<readonly [number, number]> } => {
      const wob = (k: number, by: number): number => 0.5 + 0.5 * Math.sin(zz * k + by * s);
      const end = 1 - smooth(4.1, W.reach - 0.25, Math.abs(zz - z0)); // it runs out before the piers
      const wide = 0.05 + end * (0.13 + 0.115 * smooth(0.15, 0.6, wob(1.7, 1) * 0.6 + wob(5.3, 2) * 0.4)) - end * random() * 0.05;
      const heap = (0.025 + 0.06 * wob(3.3, 1) * wob(1.1, 3)) * (0.3 + 0.7 * end);
      const wet = (k: number): number => 0.68 + 0.2 * wob(4.1, k) + random() * 0.24;
      const [a, b, c] = [wet(1), wet(2), wet(3)];
      return {
        // Down with the verge where that falls away from the road by the piers, or its end stands off the ground.
        row: [into(zz, heap + 0.02, 0.005), into(zz, 0.01 + heap * 0.5, wide * 0.42), into(zz, 0.005 + random() * 0.01, wide * 0.75), into(zz, -0.03, wide)]
          .map(([x, y, z], i): V3 => [x, Math.min(y, ground(x, z) + (heap + 0.02) * (1 - i / 2)), z]),
        shade: [[0.3 * a, 0.22 * a, 0.135 * a], [0.38 * b, 0.285 * b, 0.18 * b], [0.44 * c, 0.35 * c, 0.22 * c], [0.32, 0.33, 0.15]],
        uv: [0, 0.42, 0.75, 1].map((k) => [zz * 8, k * wide * 8]), // so fine that a stone's lichen is only grit here
      };
    };
    let was = washed(n + 0.06);
    const paces = Math.round((f - n - 0.12) / 0.19);
    for (let i = 1; i <= paces; i++) { // from inside the one pier to inside the other
      const z = n + 0.06 + (f - n - 0.12) * i / paces;
      const [a, b] = [was, washed(z)];
      const up: V3 = unit([-s * 0.25, 1, 0]);
      for (let i = 0; i < 3; i++) {
        const pick = <T>(of: (w: typeof a) => readonly T[]): T[] => [of(a)[i], of(b)[i], of(b)[i + 1], of(a)[i + 1]].filter((v): v is T => v !== undefined);
        stones.patch(pick((w) => w.row), [up, up, up, up], pick((w) => w.shade), pick((w) => w.uv));
      }
      was = b;
    }

    // The coping: half-round stones, a few of them chipped at a corner and two put back in a paler stone, cut squarer.
    const cap: Face = (z, a, o) => {
      const mid = laneX + s * ((inner + outer) / 2 + splay(z));
      return [mid - Math.cos(a) * (0.31 + o), road(z) + W.high - 0.012 + Math.sin(a) * (0.17 + o), z];
    };
    const steps = 6;
    const round = (j: number): V3 => [-Math.cos((Math.PI * j) / steps), Math.sin((Math.PI * j) / steps), 0];
    // From one round edge to the next, each with its corners and its colours.
    type Edge = { at: V3[], shade: Shade[] };
    const roll = (from: Edge, to: Edge, off: number, long: number): void => {
      for (let i = 0; i < steps; i++) {
        const [a, b, d, e] = [from.at[i], from.at[i + 1], to.at[i + 1], to.at[i]];
        if (!a || !b || !d || !e) continue;
        const shades = [from.shade[i], from.shade[i + 1], to.shade[i + 1], to.shade[i]].map((c): Shade => c ?? [1, 1, 1]);
        stones.patch([a, b, d, e], [round(i), round(i + 1), round(i + 1), round(i)], shades, [[off, i * 0.11], [off, (i + 1) * 0.11], [off + long, (i + 1) * 0.11], [off + long, i * 0.11]]);
      }
    };
    let z = n + 0.05;
    let k = 0;
    let last: V3[] | null = null;
    let sat = 0; // how the stone before it sat
    while (z < f - 0.1) {
      const end = f - 0.05 - z < 0.66 ? f - 0.05 : z + 0.34 + random() * 0.16;
      const reset = k === 6 || k === (s > 0 ? 14 : 19);
      const chip = k % 8 === 3 ? 2 + Math.floor(random() * 3) : -1; // the corner of its edge that has gone
      const own: Shade = reset ? [1.28, 1.16, 0.95] : stones.shade();
      const lift = (random() - 0.5) * 0.02;
      const row = (zz: number, first: boolean): V3[] => Array.from({ length: steps + 1 }, (_, i) => {
        const a = (Math.PI * i) / steps;
        const gone = first && i === chip ? -0.045 : 0;
        const square = reset ? 0.025 * Math.abs(Math.sin(2 * a)) : 0;
        const p = cap(zz, a, lift + gone + square);
        // Its two edges come down to its flat foot, however the stone itself sits, where the mortar is.
        return [p[0], i === 0 || i === steps ? road(zz) + COPING.foot : p[1], p[2]];
      });
      const [r0, r1] = [row(z + 0.006, true), row(end - 0.006, false)];
      const lichen = random();
      const shade = r0.map((_, i): Shade => mix3(own, [0.86, 0.88, 0.55], i > 1 && i < steps - 1 ? lichen * 0.45 : 0));
      const broken = shade.map((c, i): Shade => (i === chip ? [c[0] * 1.15, c[1] * 1.13, c[2] * 1.08] : c)); // fresh stone where it has gone
      // The joint before it: lime mortar a finger wide from the one stone's edge to the next's, so there is nothing to see through.
      const lime = r0.map((_, i): Shade => { const m = 0.84 + 0.1 * Math.sin(i * 2.1 + z * 9); return [m, m * 0.95, m * 0.82]; });
      // The bed of mortar it sits in, inside its own edges and as deep as the wall's top course stops short of it: its two edges, a little back in the joint,
      // and the coping's own underside out from it, which is all of it you see from under. Laid stone by stone, so it runs with the foot of each.
      const [za, zb] = [k ? z : n, end > f - 0.06 ? f : end];
      const mortar: Shade = [0.8, 0.75, 0.62];
      for (const e of [-1, 1]) {
        const at = (zz: number, off: number, down: number): V3 => [laneX + s * ((inner + outer) / 2 + splay(zz)) + e * off, road(zz) + COPING.foot - down, zz];
        const [wall, lip, was] = [(outer - inner) / 2 + 0.014, 0.31 + lift, 0.31 + sat]; // out to this stone's own edge, or there is a slit between them
        const [zc, zd] = [k ? z + 0.006 : n, end - 0.006];
        stones.patch([at(za, wall, COPING.bed), at(zb, wall, COPING.bed), at(zb, wall, -0.005), at(za, wall, -0.005)], Array.from({ length: 4 }, (): V3 => [e, 0, 0]), [mortar, mortar, mortar, mortar], [[za * 4, 0], [zb * 4, 0], [zb * 4, 0.2], [za * 4, 0.2]]);
      const undersides = [[at(zc, wall, 0), at(zd, wall, 0), at(zd, lip, 0), at(zc, lip, 0)]];
        if (k) undersides.push([at(z - 0.006, wall, 0), at(zc, wall, 0), at(zc, lip, 0), at(z - 0.006, was, 0)]); // and across the joint before it
        for (const q of undersides) stones.patch(q, Array.from({ length: 4 }, (): V3 => unit([e, -0.7, 0])), [mortar, mortar, own, own], q.map((p, i) => [p[2], i < 2 ? 0 : 0.05]));
      }
      if (last) roll({ at: last, shade: lime }, { at: r0, shade: lime }, random(), 0.012);
      roll({ at: r0, shade: broken }, { at: r1, shade }, random(), end - z);
      last = r1;
      sat = lift;
      z = end;
      k++;
    }
    // The wall's core, up into the coping, so no light shows through a joint.
    const core0: Shade = [0.3, 0.28, 0.24];
    for (let i = 0; i < 12; i++) {
      const [za, zb] = [n + ((f - n) * i) / 12, n + ((f - n) * (i + 1)) / 12];
      const uvs = [[za, 0], [zb, 0], [zb, 0.6], [za, 0.6]] as const;
      for (const side of [-1, 1]) {
        const mid: Face = (zz, v, o) => out(zz, v, o - 0.25 + side * 0.02);
        core.patch([mid(za, 0, 0), mid(zb, 0, 0), mid(zb, W.high + 0.11, 0), mid(za, W.high + 0.11, 0)], Array.from({ length: 4 }, (): V3 => [side * s, 0, 0]), [core0, core0, core0, core0], uvs);
      }
    }

    // The piers the parapet ends on: whole squared stones, two to a course and each course turned across the last, so every corner is one stone, long on this
    // side and short on that; on a plinth sunk in the ground under its lowest corner, under a cap with weathered sides.
    for (const e of [-1, 1]) {
      const { x: px, z: pz, half: h, base } = bridgePier({ x: laneX, halfWidth: inner - LANE_BRIDGE.inner }, z0, s, e);
      const stood = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => ground(px + i * base, pz + j * base)));
      const [low, step] = [Math.min(...stood) - 0.3, Math.max(...stood) + 0.1];
      const top = road(pz) + W.high + 0.24;
      const mudded: Tint = (p, own) => mix3(own, [0.3, 0.24, 0.15], (1 - smooth(0.02, 0.34, p[1] - ground(p[0], p[2]))) * 0.7);
      stones.block([px - base, low, pz - base], [px + base, step, pz + base], mudded, { worn: 0.022, skip: ['y-'] });
      for (let q = 0; q < 4; q++) { // the mortar in its joints
        const [cs, sn, back] = [Math.round(Math.cos((q * Math.PI) / 2)), Math.round(Math.sin((q * Math.PI) / 2)), h - 0.02];
        const side = (u: number, y: number): V3 => [px + cs * back - sn * u, y, pz + sn * back + cs * u];
        const lime: Shade = [0.4, 0.38, 0.31];
        stones.patch([side(-back, step - 0.02), side(back, step - 0.02), side(back, top), side(-back, top)], Array.from({ length: 4 }, (): V3 => [cs, 0, sn]), [lime, lime, lime, lime], [[0, 0], [2, 0], [2, 4], [0, 4]]);
      }
      courses(random, step, top, 0.2, 0.3).forEach(([y0, y1], i) => {
        const at = (i % 4 < 2 ? 0.11 : -0.11) + (random() - 0.5) * 0.05;
        const out = (): number => h + (random() - 0.5) * 0.012;
        const [joint, bedding] = [0.004, 0.003];
        for (const half of [-1, 1]) {
          const [a, b] = half < 0 ? [-out(), at - joint] : [at + joint, out()]; // its reach along the course
          const [c, d] = [-out(), out()]; // and across it
          const [y, yy] = [y0 + bedding, y1 - bedding];
          if (i % 2) stones.block([px + a, y, pz + c], [px + b, yy, pz + d], mudded, { skip: ['y-', 'y+', half < 0 ? 'x+' : 'x-'] });
          else stones.block([px + c, y, pz + a], [px + d, yy, pz + b], mudded, { skip: ['y-', 'y+', half < 0 ? 'z+' : 'z-'] });
        }
      });
      const own: Shade = [0.98, 0.95, 0.84];
      const [lid, worn] = [h + 0.06, 0.014];
      stones.block([px - lid, top, pz - lid], [px + lid, top + 0.1, pz + lid], (_, o) => o, { own, worn, skip: ['y+'] });
      for (let q = 0; q < 4; q++) {
        const [cs, sn] = [Math.round(Math.cos((q * Math.PI) / 2)), Math.round(Math.sin((q * Math.PI) / 2))];
        const eaves = lid - worn;
        const slope = (u: number, v: number): V3 => [px + cs * (eaves - v) - sn * u, top + 0.097 + v * 0.36, pz + sn * (eaves - v) + cs * u];
        const nrm = unit([cs * 0.36, 1, sn * 0.36]);
        stones.patch([slope(-eaves, 0), slope(eaves, 0), slope(0, eaves)], [nrm, nrm, nrm], [own, own, [0.86, 0.88, 0.6]], [[0, 0], [0.84, 0], [0.42, 0.42]]);
      }
    }

    // The ring of wedge-shaped stones, proud of the face, their backs uneven and the key a little longer; the jambs' quoins under it. Each runs back into the
    // arch as well (`under`, `inside`), so the barrel's mouth is the same stones as the ring and there is no joint to see into between the two.
    const skewed = (o: number): number => archZ(laneX + s * (outer + o));
    const turn: Face = (a, r, o) => [laneX + s * (outer + o), middle + Math.cos(a) * r, skewed(o) + Math.sin(a) * r];
    const under: Face = (v, u, o) => {
      const r = radius + 0.004 - o;
      return [laneX + s * (outer + v), middle + Math.cos(u / radius) * r, skewed(v) + Math.sin(u / radius) * r];
    };
    const reveal = [-0.26, 0.055] as const; // how far back they go, and out to the ring's own face
    const wedges = 17;
    for (let i = 0; i < wedges; i++) {
      const [a, b] = [-sweep + (2 * sweep * i) / wedges, -sweep + (2 * sweep * (i + 1)) / wedges];
      const key = i === (wedges - 1) / 2;
      const far = radius + W.ring + (key ? 0 : random() * 0.028);
      // In the ring's own metres, or a stone's edges would be drawn in by angle.
      const bent: Face = (u, r, o) => turn(u / radius, r, o);
      const own = stones.shade();
      const heights = [turn(a, radius, 0), turn(b, radius, 0), turn(a, far, 0), turn(b, far, 0)].map((p) => p[1]);
      const marks = tide(Math.min(...heights), Math.max(...heights));
      stones.lay(bent, [[a * radius, radius + 0.004], [b * radius, radius + 0.004], [b * radius, far], [a * radius, far]], damp, { proud: key ? 0.08 : 0.07, even: true, rough: 0.008, own, marks });
      stones.lay(under, [[reveal[0], a * radius], [reveal[1], a * radius], [reveal[1], b * radius], [reveal[0], b * radius]], soaked, { proud: 0.022, joint: 0.004, even: true, rough: 0, own, marks: marks && { ...marks, tint: dark(marks.tint, deep) } });
    }
    const jamb: Face = (u, y, o) => [laneX + s * (outer + o), y, skewed(o) + u];
    for (const e of [-1, 1]) {
      const wide = [0.4, 0.27];
      [[bed - 0.12, level - 0.05], [level - 0.05, spring]].forEach(([y0 = 0, y1 = 0], i) => {
        const w = wide[i] ?? 0.3;
        const own = stones.shade();
        stones.lay(jamb, [[e * (open + 0.004), y0], [e * (open + w), y0], [e * (open + w), i ? y1 + w * (spring - middle) / open : y1], [e * (open + 0.004), y1]], damp, { proud: 0.07, even: true, rough: 0.012, own });
        const inside: Face = (v, y, o) => [laneX + s * (outer + v), y, skewed(v) + e * (open + 0.004 - o)];
        stones.lay(inside, [[reveal[0], y0], [reveal[1], y0], [reveal[1], y1], [reveal[0], y1]], soaked, { proud: 0.018, joint: 0.004, even: true, rough: 0, own }); // out past the back of the front one's worn corner, or there is a dark slot between them
      });
    }

    // The banks beside the wall run on to it as turf (`bridgeBank`), over earth that closes them in under the arch.
    // `u` m along from the arch's line and `v` out from the lane's middle.
    const apron: Face = (u, v, o) => {
      const x = laneX + s * v;
      const zz = archZ(x) + u;
      return [x, bankAt(span, ground, bed, s, v, zz) + o, zz];
    };
    // The earth, so nothing shows where the turf stops: close under it at the arch's feet, and well under it up the bank.
    const deepAt = (u: number): number => -0.12 - 0.08 * smooth(open, open + 0.3, Math.abs(u));
    for (let u = -BRIDGE_CUT.along - 0.1; u < BRIDGE_CUT.along; u += 0.45) {
      const earth: Shade = [0.2, 0.2, 0.1];
      const across = [inner + 0.12, outer, 3.6, 3.8, 4.1];
      for (let i = 0; i + 1 < across.length; i++) {
        const [va, vb] = [across[i] ?? outer, across[i + 1] ?? outer];
        core.patch([apron(u, va, deepAt(u)), apron(u + 0.45, va, deepAt(u + 0.45)), apron(u + 0.45, vb, deepAt(u + 0.45)), apron(u, vb, deepAt(u))], Array.from({ length: 4 }, (): V3 => [0, 1, 0]), [earth, earth, earth, earth], [[u, va], [u + 0.45, va], [u + 0.45, vb], [u, vb]]);
      }
      // Where the banks close in on the arch's feet the earth stands over the bed, so it is faced down to it, or you see out under the ground between them.
      const foot = (k: number): V3 => { const top = apron(k, inner + 0.12, deepAt(k)); return [top[0], Math.min(top[1], bed) - 0.1, top[2]]; };
      if (Math.abs(u) < open + 0.6) core.patch([foot(u), foot(u + 0.45), apron(u + 0.45, inner + 0.12, deepAt(u + 0.45)), apron(u, inner + 0.12, deepAt(u))], Array.from({ length: 4 }, (): V3 => [-s, 0, 0]), [earth, earth, earth, earth], [[u, 0], [u + 0.45, 0], [u + 0.45, 0.4], [u, 0.4]]);
    }
    // The rough stones the arch's feet stand behind, where a brook leaves them: a big one and two by it at each corner.
    // Each is set as the slope lies, at least half of it in the ground, and dark with earth where it goes in.
    const turf = (x: number, zz: number): number => { const v = Math.abs(x - laneX); return v > BRIDGE_CUT.to ? ground(x, zz) : bankAt(span, ground, bed, s, Math.max(outer, v), zz); };
    const wetted: Tint = (p, own) => {
      const c = damp(p, [own[0] * 0.86, own[1] * 0.84, own[2] * 0.74], 'face');
      return mix3([0.13, 0.12, 0.06], c, 0.15 + 0.85 * smooth(-0.01, 0.13, p[1] - turf(p[0], p[2])));
    };
    for (const [u, v, size, shape] of [[-1.68, 3.78, 0.7, 'block'], [-2.14, 3.86, 0.5, 'boulder'], [-1.5, 4.3, 0.44, 'boulder'], [1.72, 3.78, 0.66, 'block'], [2.18, 3.9, 0.46, 'boulder'], [1.46, 4.34, 0.46, 'boulder']] as const) {
      const g = roughRock(random, shape);
      g.scale(size, size, size).rotateY(random() * 6);
      const p = apron(u, v, 0);
      const [x, zz] = [p[0], p[2]];
      const slope = new THREE.Vector3(turf(x - 0.2, zz) - turf(x + 0.2, zz), 0.4, turf(x, zz - 0.2) - turf(x, zz + 0.2)).normalize();
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), slope));
      g.computeBoundingBox();
      const box = g.boundingBox ?? new THREE.Box3();
      // Its middle goes down to the lowest ground under it, so the downhill side of it is in the bank as well as the uphill.
      const lowest = Math.min(...[[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].map(([i = 0, j = 0]) => turf(x + i * size * 0.4, zz + j * size * 0.4)));
      g.translate(x, Math.max(lowest - size * 0.12, level - 0.1) - (box.min.y + box.max.y) / 2, zz);
      stones.rock(g, wetted, () => bed); // cut only under the brook's bed: cut to the slope, its ragged foot shows over the water
    }
  }

  // The barrel: the soffit's stones in courses along it, the walls it springs from, and the bed between them.
  const soffit: Face = (x, a, o) => {
    const t = a / radius;
    const r = radius - o;
    return [laneX + x, middle + Math.cos(t) * r, archZ(laneX + x) + Math.sin(t) * r];
  };
  const [w, e] = [[-outer + 0.19, -outer + 0.19], [outer - 0.19, outer - 0.19]] as const; // from over the back of the one ring's stones to over the other's
  const arc = sweep * radius;
  const rows = 10;
  for (let i = 0; i < rows; i++) stones.course(soffit, [-arc + (2 * arc * i) / rows, -arc + (2 * arc * (i + 1)) / rows], w, e, soaked, { least: 0.55, most: 1.1, proud: 0.01, rough: 0.012, marks: () => { const ys = [i, i + 1].map((j) => soffit(0, -arc + (2 * arc * j) / rows, 0)[1]); return tide(Math.min(...ys), Math.max(...ys), undefined, (t) => dark(t, deep)); } });
  for (const side of [-1, 1]) {
    const wall: Face = (x, y, o) => [laneX + x, y, archZ(laneX + x) + side * (open - o)];
    stones.course(wall, [bed - 0.12, level - 0.05], w, e, soaked, { least: 1.2, most: 2, proud: 0.03, split: 0 }); // under the water
    stones.course(wall, [level - 0.05, spring], w, e, soaked, { least: 0.55, most: 1.1, proud: 0.03, split: 0 });
  }
  // Rubble behind them all, close, so no light comes in through a joint.
  const packed: Shade = [0.3, 0.3, 0.2];
  const shell: V3[][] = [-1, 1].map((end) => {
    const x = end * (outer + 0.03);
    const arcs = Array.from({ length: 11 }, (_, i) => soffit(x, -arc + (2 * arc * i) / 10, -0.035));
    const wallFoot = (side: number): V3 => [laneX + x, bed - 0.12, archZ(laneX + x) + side * (open + 0.035)];
    return [wallFoot(-1), ...arcs, wallFoot(1)];
  });
  const [near = [], off = []] = shell;
  for (let i = 0; i + 1 < near.length; i++) {
    const [a, b, c, d] = [near[i], near[i + 1], off[i + 1], off[i]];
    if (!a || !b || !c || !d) continue;
    const m = (a[2] + b[2]) / 2 - archZ(a[0]);
    const inward = unit([0, middle - (a[1] + b[1]) / 2, -m]);
    core.patch([a, b, c, d], [inward, inward, inward, inward], [packed, packed, packed, packed], [[0, i * 0.3], [0, i * 0.3 + 0.3], [6.8, i * 0.3 + 0.3], [6.8, i * 0.3]]);
  }
  // The brook's bed under it, one with the bank's own at each mouth (`bridgeBank` runs level in to it) and lying just under that where the two meet: silt and
  // fine gravel, so finely laid over that the stones' own markings are only grit.
  const bedRows = [-3.62, -3.4, -3.3, -2.4, -1.4, -0.5, 0.5, 1.4, 2.4, 3.3, 3.4, 3.62];
  const across = [-1, -0.62, -0.2, 0.25, 0.66, 1].map((k) => k * (open + 0.14));
  const bedAt = (v: number, u: number): V3 => {
    const x = laneX + v;
    const zz = archZ(x) + u;
    return [x, Math.abs(v) > 3.35 ? bankAt(span, ground, bed, Math.sign(v), Math.abs(v), zz) - 0.02 : bed + 0.012 + 0.012 * Math.sin(v * 2.3 + u * 3.1), zz];
  };
  const gravel = (v: number, u: number): Shade => { const k = 0.8 + 0.22 * Math.sin(v * 1.9 + u * 2.3) + 0.16 * Math.sin(v * 5.3 - u * 4.7); return [0.25 * k, 0.21 * k, 0.135 * k]; };
  for (let i = 0; i + 1 < bedRows.length; i++) for (let j = 0; j + 1 < across.length; j++) {
    const [a = 0, b = 0, c = 0, d = 0] = [bedRows[i], bedRows[i + 1], across[j], across[j + 1]];
    const at = [[a, c], [b, c], [b, d], [a, d]] as const;
    stones.patch(at.map(([v, u]) => bedAt(v, u)), at.map((): V3 => [0, 1, 0]), at.map(([v, u]) => gravel(v, u)), at.map(([v, u]) => [v * 7, u * 7] as const));
  }

  return { stones: stones.geometry(), core: core.geometry(), plants: bridgePlants({ span, z0, level, heightAt, levelAt }, random, stones.joints) };
}

/** A leafy card from the plants' atlas at `at`, `size` m long, lying along `up` and facing `out`. */
function leafCard(col: 'alder' | 'dock', at: V3, up: V3, out: V3, size: number, shade: Shade): THREE.BufferGeometry {
  const [u0, u1] = ATLAS[col];
  const side = unit(cross(up, out));
  const corner = (a: number, b: number): V3 => [at[0] + side[0] * a * size + up[0] * b * size, at[1] + side[1] * a * size + up[1] * b * size, at[2] + side[2] * a * size + up[2] * b * size];
  const quad = [[-0.3, 0], [0.3, 0], [0.3, 1], [-0.3, 0], [0.3, 1], [-0.3, 1]] as const;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(quad.flatMap(([a, b]) => [...corner(a, b)]), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(quad.flatMap(() => [...unit([out[0], out[1] + 0.5, out[2]])]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(quad.flatMap(([a, b]) => [a < 0 ? u0 + 0.004 : u1 - 0.004, 0.02 + b * 0.96]), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(quad.flatMap(() => [...shade]), 3));
  return g;
}

/**
 * A hart's-tongue's frond from its root at `at`: a strap `len` m long and broadest past its middle, folded a little along its rib, going out along `to`
 * (level, a metre long) and up by `rise` before its own weight brings it over, to a blunt point. Its colour is its own, dark and glossy, paler along the rib.
 */
function frond(at: V3, to: V3, rise: number, len: number, width: number, shade: Shade): THREE.BufferGeometry {
  const side: V3 = [-to[2], 0, to[0]];
  const spine = [[0, 0.42], [0.3, 0.86], [0.68, 1], [0.92, 0.6], [1, 0]].map(([t = 0, w = 0]) => {
    const [out, up] = [len * t * (0.95 - 0.25 * t), len * (rise * t - (0.55 + rise * 0.55) * t * t)];
    const heart: V3 = [at[0] + to[0] * out, at[1] + up, at[2] + to[2] * out];
    const edge = (e: number): V3 => [heart[0] + side[0] * e * w * width / 2, heart[1] + w * width * 0.16, heart[2] + side[2] * e * w * width / 2];
    return { heart, left: edge(-1), right: edge(1), k: 0.7 + 0.4 * t };
  });
  const [u0, u1] = ATLAS.white;
  const [pos, col]: [number[], number[]] = [[], []];
  spine.slice(1).forEach((b, i) => {
    const a = spine[i];
    if (!a) return;
    for (const e of ['left', 'right'] as const) {
      const rib = (q: typeof b): readonly [V3, number] => [q.heart, q.k * 1.45];
      const rim = (q: typeof b): readonly [V3, number] => [q[e], q.k * 0.9];
      const quad = [rib(a), rim(a), rim(b), rib(a), rim(b), rib(b)].slice(0, i === spine.length - 2 ? 3 : 6);
      for (const [p, k] of e === 'right' ? quad : quad.reverse()) { pos.push(...p); col.push(shade[0] * k, shade[1] * k, shade[2] * k); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => [(u0 + u1) / 2, 0.5]).flat(), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** What grows on the bridge and what the brook leaves against it: ivy over the north end of the west parapet, hart's-tongue ferns in the joints by the water (`joints`, a corner of each stone), twigs and leaves at the arch's upstream foot. */
function bridgePlants({ span, z0, level, heightAt, levelAt }: LaneBridgePlan, random: Random, joints: readonly V3[]): THREE.BufferGeometry {
  const W = LANE_BRIDGE_WALL;
  const parts: THREE.BufferGeometry[] = [];
  const wallX = (s: number, out: number): number => span.x + s * (span.face + out);
  // The ivy: up the outer face from its foot by the pier, spreading along the wall as it climbs, over the coping and hanging a little down the road's side.
  // Each leaf lies on whatever stands furthest out under its length, the pier or the string course, or that would cut it off along its edge.
  const west = (z: number): number => heightAt(span.x - span.inner + 0.1, z);
  const lies = (along: number, t: number): number => (along < 0.62 ? 0.17 : t > -0.42 && t < 0.13 ? 0.125 : 0.05);
  const [b0, b1] = ATLAS.deadBark;
  for (let i = 0; i < 4; i++) { // its stems, up out of the ground
    const z = z0 - W.reach + 0.34 + i * 0.16 + random() * 0.08;
    const bend = W.splay * smooth(W.bend, W.reach, Math.abs(z - z0));
    let [y, at] = [west(z) - 0.36, z];
    for (let k = 0; k < 4; k++) { // a crooked one, a hand and a half at a time, with leaves all the way up it
      const [turn, long] = [(random() - 0.4) * 0.9, 0.27];
      const g = strip({ len: long + 0.01, width: 0.017 - k * 0.003, lean: 0, droop: 0, segs: 1, taper: 0.18, col: 'deadBark', shade: '#a08c70' });
      parts.push(g.rotateX(turn).translate(wallX(-1, bend + (i < 2 ? 0.16 : 0.12) + i * 0.007 + (k % 2) * 0.0035), y, at)); // each a little off the last one's plane, or their ends flicker
      for (let j = 0; j < 4; j++) {
        const [up, green] = [random() * long, 0.55 + random() * 0.5];
        parts.push(leafCard('alder', [wallX(-1, bend + (i < 2 ? 0.175 : 0.135) + random() * 0.04), y + up * Math.cos(turn) - 0.05, at + up * Math.sin(turn)], unit([-0.1, 1, (random() - 0.5) * 3]), unit([-1, 0.35, (random() - 0.5) * 0.7]), 0.13 + random() * 0.1, [0.4 * green, 0.62 * green, 0.3 * green]));
      }
      y += long * Math.cos(turn);
      at += long * Math.sin(turn);
    }
  }
  for (let i = 0; i < 222; i++) {
    const along = random() ** 1.4 * 2.5;
    const z = z0 - W.reach - 0.3 + along;
    const bend = W.splay * smooth(W.bend, W.reach, Math.abs(z - z0));
    const top = W.high + 0.17 + (along < 0.75 ? 0.18 : 0);
    const reach = top + 0.3 - along * 0.28 - Math.max(0, along - 0.9) * (0.25 + 0.3 * Math.sin(along * 7 + 1)); // how far up and over it has got here
    const under = -0.4 + 1.05 * smooth(0.85, 2.1, along); // and how low it still grows: from the ground by the pier, only along the top further on
    const t = under + random() ** 0.75 * Math.max(0.12, reach + (along < 1.7 ? 0.46 : 0) - under);
    const green = 0.55 + random() * 0.5;
    const shade: Shade = [0.4 * green, 0.62 * green, 0.3 * green];
    const thick = lies(along, t) + random() * 0.06;
    const lean = (random() - 0.5) * 2.6;
    const pier = along < 0.62 ? 0.12 : 0;
    if (pier && t > W.high - 0.12) continue; // it stops under the pier's cap
    if (t < top) parts.push(leafCard('alder', [wallX(-1, bend + thick), west(z) + t, z], unit([-0.1, 1, lean]), unit([-1, 0.35, (random() - 0.5) * 0.7]), 0.2 + random() * 0.13, shade));
    else if (t < top + 0.5) {
      const a = Math.PI * (t - top) * 2; // round the coping
      const [rise, side] = [0.17 * Math.sin(a), Math.cos(a)];
      parts.push(leafCard('alder', [wallX(-1, bend + 0.06 - (t - top) * 1.24), west(z) + W.high + rise + 0.03, z], unit([Math.sin(a) + 0.2, side, lean * 0.6]), unit([-side, Math.sin(a) + 0.25, 0.2]), 0.15 + random() * 0.08, shade));
    }
    else parts.push(leafCard('alder', [wallX(-1, bend - 0.57 - pier - random() * 0.05), west(z) + top - (t - top - 0.5) * 2.4, z], unit([0.1, -1, lean]), unit([1, 0.35, 0]), 0.2 + random() * 0.1, shade));
  }
  // And down the road's side from it, one mat over the coping and close on the wall by the pier, thinner and shorter along it (#1534): the few that hung there by
  // themselves were loose clumps with bare stone between. From a stream of its own, so nothing else on the bridge moves.
  const mat = seeded(1534);
  for (let i = 0; i < 72; i++) {
    const along = 0.6 + mat() ** 1.5 * 1.15;
    const z = z0 - W.reach - 0.3 + along;
    const bend = W.splay * smooth(W.bend, W.reach, Math.abs(z - z0));
    const green = 0.5 + mat() * 0.45;
    const shade: Shade = [0.4 * green, 0.62 * green, 0.3 * green];
    const lean = (mat() - 0.5) * 1.6;
    const far = (along - 0.6) / 1.15;
    if (i % 3 === 0) { // over the coping's back
      const a = Math.PI * (0.45 + mat() * 0.5);
      parts.push(leafCard('alder', [wallX(-1, bend - 0.25 + 0.34 * Math.cos(a)), west(z) + W.high + 0.2 * Math.sin(a) + 0.01, z], unit([Math.sin(a), Math.cos(a), lean * 0.5]), unit([-Math.cos(a) + 0.1, Math.sin(a) + 0.2, 0.1]), 0.17 + mat() * 0.09, shade));
      continue;
    }
    const down = mat() ** 1.2 * (0.62 - 0.5 * far);
    parts.push(leafCard('alder', [wallX(-1, bend - 0.55 - mat() * 0.05), west(z) + W.high + 0.02 - down, z], unit([0.05, -1, lean]), unit([1, 0.4, (mat() - 0.5) * 0.6]), 0.17 + mat() * 0.1, shade));
  }
  // Hart's-tongue ferns, a few tufts of them, each half a dozen straps arching out of one joint: in the spandrels, and hanging just inside the arch where it is dampest.
  const { x: laneX, open, spring, crown } = span;
  const tuft = (near: V3, yaw: number, size: number, hung = false): void => {
    const root = joints.reduce((best, j) => (Math.hypot(j[0] - near[0], j[1] - near[1], j[2] - near[2]) < Math.hypot(best[0] - near[0], best[1] - near[1], best[2] - near[2]) ? j : best), joints[0] ?? near);
    const n = 5 + Math.floor(random() * 3);
    for (let i = 0; i < n; i++) {
      const turn = yaw + ((i + 0.5) / n - 0.5) * 2.5 + (random() - 0.5) * 0.35;
      const k = 0.8 + random() * 0.45;
      const long = (0.15 + random() * 0.08) * size;
      frondAt(root, turn, hung ? -0.1 - random() * 0.25 : 0.3 + random() * 0.75, long, 0.025 * size + random() * 0.005, hung ? [0.045 * k, 0.095 * k, 0.022 * k] : [0.07 * k, 0.15 * k, 0.032 * k]);
    }
  };
  const frondAt = (root: V3, turn: number, rise: number, long: number, wide: number, shade: Shade): void => { parts.push(frond(root, [Math.cos(turn), 0, Math.sin(turn)], rise, long, wide, shade)); };
  const radius = (open * open + (crown - spring) ** 2) / (2 * (crown - spring));
  for (const s of [-1, 1]) {
    const c = span.z + span.slope * s * span.face;
    const out = s > 0 ? 0 : Math.PI;
    for (const [dz, up, size] of [[-1.78, 0.68, 1.15], [1.84, 0.62, 1.05], [-1.42, 1.02, 0.85], [2.3, 0.92, 0.9]] as const) tuft([wallX(s, 0.02), level + up, c + dz], out, size);
    for (const [inward, side, up, size] of [[0.27, -1, 0.42, 0.95], [0.3, 1, 0.36, 0.85]] as const) {
      const x = laneX + s * (span.face - inward);
      const half = Math.sqrt(radius * radius - (spring + up - (crown - radius)) ** 2);
      tuft([x, spring + up, span.z + span.slope * (x - laneX) + side * half], (side > 0 ? -Math.PI / 2 : Math.PI / 2) - s * side * 0.5, size, true);
    }
  }
  // Rough grass along the walls' feet on the bank, where no mower or mouth gets to it, over the join of the turf and the stone.
  const ground = drawnGround(heightAt);
  for (const s of [-1, 1]) for (let u = -4.7; u < 4.8; u += 0.42 + random() * 0.3) {
    if (Math.abs(u) < 2.05) continue; // the arch and its stones
    const x = wallX(s, 0.07 + random() * 0.07);
    const z = span.z + span.slope * (x - laneX) + u;
    const y = ground(laneX + s * BRIDGE_CUT.to, z) - 0.02;
    const tall = 0.2 + random() * 0.2;
    for (let i = 0; i < 5; i++) {
      const k = 0.7 + random() * 0.45;
      const shade = new THREE.Color(0.7 * k, 0.95 * k, 0.5 * k);
      parts.push(strip({ x: x + (random() - 0.5) * 0.1, y, z: z + (random() - 0.5) * 0.2, yaw: random() * Math.PI * 2, len: tall * (0.7 + random() * 0.6), width: 0.02 + random() * 0.012, lean: 0.1 + random() * 0.4, droop: 0.2 + random() * 0.4, segs: 2, col: random() < 0.75 ? 'blade' : 'sedge', shade }));
    }
  }
  // Tufts in the mud along the road side, short and ridden over, where the verge has held on.
  for (const s of [-1, 1]) for (let z = z0 - W.reach + 0.3; z < z0 + W.reach - 0.3; z += 0.2 + random() * 0.3) {
    const splay = W.splay * smooth(W.bend, W.reach, Math.abs(z - z0));
    const x = laneX + s * (span.inner + splay - 0.17 - random() * 0.08);
    for (let i = 0; i < 4; i++) {
      const k = 0.6 + random() * 0.4;
      const [px, pz] = [x + (random() - 0.5) * 0.09, z + (random() - 0.5) * 0.2];
      parts.push(strip({ x: px, y: heightAt(px, pz) - 0.01, z: pz, yaw: random() * Math.PI * 2, len: 0.06 + random() * 0.09, width: 0.014 + random() * 0.008, lean: 0.2 + random() * 0.6, droop: 0.2 + random() * 0.4, segs: 2, col: random() < 0.6 ? 'blade' : 'sedge', shade: new THREE.Color(0.85 * k, 0.95 * k, 0.5 * k) }));
    }
  }
  // Upstream, at the north foot: thin dark twigs the brook has brought down, lying on the water against the arch's foot and the big stone by it, most of them
  // the way it holds them, along the wall, with a few of last year's leaves flat on the water in among them.
  const raftZ = span.z - span.slope * (span.face + 0.2) - 1.4;
  const afloat = levelAt(wallX(-1, 0.2));
  for (let i = 0; i < 13; i++) {
    const len = 0.16 + random() * 0.28;
    let g: THREE.BufferGeometry = new THREE.CylinderGeometry(0.0025, 0.004 + random() * 0.004, len, 4, 2, true);
    const crook = g.getAttribute('position');
    const kink = (random() - 0.5) * 0.14 * len;
    for (let k = 0; k < crook.count; k++) if (Math.abs(crook.getY(k)) < 0.01) crook.setX(k, crook.getX(k) + kink);
    g = g.toNonIndexed();
    g.rotateZ(random() * Math.PI).rotateX(Math.PI / 2 + (random() - 0.5) * 0.06).rotateY((random() - 0.5) * (i % 4 ? 0.5 : 1.5));
    g.translate(wallX(-1, 0.085 + random() ** 1.6 * 0.2), afloat + 0.002 + i * 0.0012, raftZ + 0.06 + (random() - 0.5) * 0.26);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, b0 + 0.004 + uv.getX(k) * (b1 - b0 - 0.008), uv.getY(k));
    const brown = 0.13 + random() * 0.13;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: uv.count }, () => [brown, brown * 0.8, brown * 0.6]).flat(), 3));
    parts.push(g);
  }
  for (let i = 0; i < 9; i++) {
    const [a, k, long] = [random() * Math.PI * 2, 0.7 + random() * 0.6, 0.05 + random() * 0.025];
    const leaf = frond([0, 0, 0], [Math.cos(a), 0, Math.sin(a)], 0, long, long * 0.62, [0.13 * k, 0.075 * k, 0.03 * k]);
    parts.push(leaf.scale(1, 0.1, 1).translate(wallX(-1, 0.11 + random() * 0.17), afloat + 0.014 + i * 0.0034, raftZ + 0.05 + (random() - 0.5) * 0.3));
  }
  for (const g of parts) for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  return mergeGeometries(parts);
}
