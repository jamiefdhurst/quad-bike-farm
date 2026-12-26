// The lane's bridge over the brook at Nether Thornby (#1724): one low segmental arch of stone, a wall a side in one plane from the brook's bed to its
// coping, and the barrel between them open at both ends, so the brook runs through it. Every stone is laid, not painted: a wall is a face mapped
// (along, up, out) into the world and cut into cells in courses, and each cell is one stone standing out of its joints. The road over it is the
// ground's own, which has no channel across the lane (brook.ts); beside each wall the drawn ground is cut away (`BRIDGE_CUT`, terrain.ts) and the
// bank runs level on to the wall in its place (`bridgeBank`, in the ground's own material). All numbers are metres. The road and the walls run along z, the brook (askew) along x.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATLAS, rockGeometry, strip } from './kits/nature.ts';
import type { StoneShape } from './kits/nature.ts';
import type { BridgeSpan } from './brook.ts';
import type { Random } from '../core/saveData.ts';

/** The strip of ground not drawn beside each wall: from `from` to `to` m out from the lane's middle, `along` m either side of the arch's line (the whole of the channel there). */
export const BRIDGE_CUT = { from: 3, to: 4, along: 4.4 } as const;
/** The walls: `reach` m of parapet either side of the brook, `high` m over the road, bending out `splay` m from `bend` on to a pier `pier` m square; the ring's stones `ring` m deep. */
export const LANE_BRIDGE_WALL = { reach: 5.2, high: 0.93, bend: 4, splay: 0.32, pier: 0.7, ring: 0.27 } as const;

/** How far the brook's bed is under its water at the bridge. */
export const BRIDGE_BED = 0.32;
/** How far over the brook the last flood stood, where its line is on the stones, how deep the scum it left there and how far its edge wanders. */
const FLOOD = { high: 0.54, scum: 0.05, ragged: 0.03 } as const;

type V3 = readonly [number, number, number];
type Shade = readonly [number, number, number];
/** A face of the bridge: metres along it, up it and out of it to a point in the world. */
type Face = (u: number, v: number, out: number) => V3;
/** The colour of a stone at a point: `stone` its own, `joint` down in the joint, `height` the middle of a cut piece's by its `Cuts`, which says which side of a line it is. */
type Tint = (at: V3, stone: Shade, joint: boolean, height?: number) => Shade;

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
/** Lines to cut a stone's face along, so a mark can end on one: the height of a point, and the heights to cut at. */
interface Cuts { height: (p: V3) => number; at: readonly number[] }
/** How a stone is laid: see `Stones.lay`. */
interface Lay { proud?: number; even?: boolean; joint?: number; rough?: number; own?: Shade; cuts?: Cuts }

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
  lay(face: Face, cell: ReadonlyArray<readonly [number, number]>, tint: Tint, { proud = 0.035, even = false, joint = 0.02, rough = 0.045, own = this.shade(), cuts }: Lay = {}): void {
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
    // An edge runs back into the wall, so its texture runs on past the joint; on one that stands far out, as the string course does, it is still drawn out.
    const past = (c: readonly [number, number], i: readonly [number, number]): readonly [number, number] => [c[0] * 2 - i[0], c[1] * 2 - i[1]];
    const tops = top.map((p) => tint(p, own, false));
    const feet = foot.map((p) => tint(p, own, true));
    let pieces: Corner[][] = [top.map((p, i): Corner => ({ p, n: lean(p, 0.22), uv: at(inner[i] ?? [mu, mv]) }))];
    for (const line of cuts?.at ?? []) pieces = pieces.flatMap((q) => (cuts ? cutAt(q, cuts.height, line) : [q]));
    for (const q of pieces) {
      const heart = q.reduce<V3>((sum, c) => [sum[0] + c.p[0] / q.length, sum[1] + c.p[1] / q.length, sum[2] + c.p[2] / q.length], [0, 0, 0]);
      // A cut piece takes its colour by its own middle's height, so a mark stops at the line and doesn't fade over it.
      this.patch(q.map((c) => c.p), q.map((c) => c.n), pieces.length > 1 ? q.map((c) => tint(c.p, own, false, cuts?.height(heart))) : tops, q.map((c) => c.uv));
    }
    for (let i = 0; i < cell.length; i++) {
      const j = (i + 1) % cell.length;
      const [a, b, c, d] = [foot[i], foot[j], top[j], top[i]];
      const [ca, cb, cc, cd] = [cell[i], cell[j], inner[j], inner[i]];
      if (!a || !b || !c || !d || !ca || !cb || !cc || !cd) continue;
      this.patch([a, b, c, d], [lean(a, 0.8), lean(b, 0.8), lean(c, 0.4), lean(d, 0.4)], [feet[i] ?? own, feet[j] ?? own, tops[j] ?? own, tops[i] ?? own], [at(past(ca, cd)), at(past(cb, cc)), at(cc), at(cd)]);
    }
  }

  /**
   * A course from `v0` to `v1`, between the ends `from` and `to` (each `u` at its foot and its top), in stones `least` to `most` m long, some of them
   * two thin ones on their beds (`split`, the share of them). `keep` leaves out a stone nobody could see, `stretch` lays
   * them longer in places and `cuts` are the lines to cut one along.
   */
  course(face: Face, [v0, v1]: readonly [number, number], from: readonly [number, number], to: readonly [number, number], tint: Tint, { least = 0.22, most = 0.6, proud = 0.035, even = false, rough = 0.045, split = 0.3, keep = () => true, stretch = () => 1, cuts = () => undefined, own }: {
    least?: number, most?: number, proud?: number, even?: boolean, rough?: number, split?: number, keep?: (u: number, v: number) => boolean,
    stretch?: (u: number) => number, cuts?: (u: number) => Cuts | undefined, own?: () => Shade,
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
        this.lay(face, [[half(a, lo), y0], [half(b, lo), y0], [half(b, hi), y1], [half(a, hi), y1]], tint, { proud, even, rough, own: own?.(), cuts: cuts(at) });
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
      // Broken stone is flatter-faced than its smooth normals say, and each face takes the texture square on from the side it looks to, so none smears.
      const at = (k: number): V3 => [p.getX(k), p.getY(k), p.getZ(k)];
      const flat = unit(cross(sub(at(t + 1), at(t)), sub(at(t + 2), at(t))));
      this.nrm.push(...unit([n.getX(i) + flat[0] * 0.8, n.getY(i) + flat[1] * 0.8, n.getZ(i) + flat[2] * 0.8]));
      const [ax, ay, az] = flat.map(Math.abs);
      const [x, y, z] = at(i);
      const uv = (ay ?? 0) >= (ax ?? 0) && (ay ?? 0) >= (az ?? 0) ? [x, z] : (ax ?? 0) >= (az ?? 0) ? [z, y] : [x, y];
      this.uv.push((uv[0] ?? 0) * 1.4, (uv[1] ?? 0) * 1.4);
      this.col.push(...tint([p.getX(i), p.getY(i), p.getZ(i)], [c.getX(i), c.getY(i), c.getZ(i)], false));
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

/** What the bridge is built from: its place, the brook's middle at the lane (`z0`), the water's height there and the ground's height, to the ground's own 1 m lines. */
export interface LaneBridgePlan { span: BridgeSpan; z0: number; level: number; heightAt(x: number, z: number): number }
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
 * across from the drawn ground's edge, so the turf simply meets the stone, rising to the road's verge at the ends of the cut, and falling under the bed in the
 * arch's mouth, so no lip of it hangs out over the water there.
 */
function bankAt(span: BridgeSpan, ground: (x: number, z: number) => number, bed: number, s: number, v: number, z: number): number {
  const x = span.x + s * v;
  const u = Math.abs(z - span.z - span.slope * (x - span.x));
  const flat = ground(span.x + s * BRIDGE_CUT.to, z);
  const mouth = (1 - smooth(span.open + 0.05, span.open + 0.3, u)) * (1 - smooth(span.face, BRIDGE_CUT.to - 0.1, v));
  const y = flat + (v < BRIDGE_CUT.to ? (ground(x, z) - flat) * smooth(3.2, BRIDGE_CUT.along, u) : 0);
  return y + Math.min(0, bed - 0.1 - y) * mouth;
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
      nrm.push(...unit([ground(edge - 1, z) - ground(edge + 1, z), 2, ground(edge, z - 1) - ground(edge, z + 1)]));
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

export function laneBridgeParts({ span, z0, level, heightAt }: LaneBridgePlan, random: Random): LaneBridgeParts {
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

  // What the water does to the stones: dark and slimed at the water, green-brown up to the line the last flood left, level but ragged, with a pale scum along
  // it, and over it clean but for the moss, which is thick in the joints and creeps out on to the stones' edges.
  const overFlood = (p: V3): number => p[1] - level - FLOOD.high + FLOOD.ragged * (Math.sin(p[2] * 3.7 + p[0] * 2.1) * 0.6 + Math.sin(p[2] * 9.3 - p[0] * 1.3) * 0.4);
  const damp: Tint = (at, own, joint, height = overFlood(at)) => {
    const h = at[1] - level;
    const uneven = 0.05 * Math.sin(at[2] * 5.1 + at[0] * 2.3) + 0.04 * Math.sin(at[2] * 13 + 1);
    const silt = mix3([0.25, 0.26, 0.1], [0.46, 0.42, 0.22], smooth(0.2, FLOOD.high, h + uneven)); // browner and drier to the line
    const stained = mix3(mix3(own, silt, 0.8), [0.12, 0.145, 0.08], (1 - smooth(0.02, 0.26, h + uneven)) * 0.85);
    const creep = clamp01(0.5 + 0.5 * Math.sin(at[2] * 2.7 + at[1] * 3.1 + at[0]) + 0.35 * Math.sin(at[2] * 7.3 + at[1] * 9)) * (1 - smooth(0.7, 1.9, h));
    const clean = mix3(own, [own[0] * 0.5, own[1] * 0.68, own[2] * 0.34], creep * 0.55);
    const c = height > 0 ? clean : height > -FLOOD.scum ? mix3(own, [0.95, 0.88, 0.62], 0.7) : stained;
    return joint ? mix3([c[0] * 0.55, c[1] * 0.53, c[2] * 0.47], [0.16, 0.27, 0.06], creep * 0.92) : c;
  };
  const flood: Cuts = { height: overFlood, at: [-FLOOD.scum, 0] };
  const dark = (tint: Tint, k: (at: V3) => number): Tint => (at, own, joint, height) => {
    const c = tint(at, own, joint, height);
    const f = k(at);
    return [c[0] * f, c[1] * f, c[2] * f];
  };

  const splay = (z: number): number => W.splay * smooth(W.bend, W.reach, Math.abs(z - z0));
  for (const s of [-1, 1]) {
    const road = (z: number): number => heightAt(laneX + s * (inner - 0.1), z);
    const out: Face = (z, v, o) => [laneX + s * (outer + splay(z) + o), road(z) + v, z];
    const into: Face = (z, v, o) => [laneX + s * (inner + splay(z) - o), road(z) + v, z];
    const [n, f] = [z0 - W.reach, z0 + W.reach];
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
      const laid = { keep: seen, stretch: far, split: 0.24, cuts: () => flood };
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
    for (const row of courses(random, 0.1, W.high + 0.05, 0.16, 0.25)) stones.course(out, row, [n, n], [f, f], damp, { least: 0.26, most: 0.68, stretch: far, split: 0.14 });
    // The parapet's face to the road: mud thrown up its foot by the tyres, and here and there the streaks a tyre has left rubbing along it, two together
    // and level with the road, as a wheel leaves them.
    const over = (p: V3): number => p[1] - road(p[2]);
    // Each from, to and how dark, its ends run out along the wall at their own places.
    const streaks = [[0.285, 0.296, 0.4], [0.322, 0.344, 0.55], [0.352, 0.36, 0.35], [0.392, 0.404, 0.45]] as const;
    const rubbed = (zz: number, i: number): number => smooth(0.25, 0.95, Math.sin(zz * 1.25 + s * 2 + i * 0.35));
    const splashed: Tint = (p, own, joint, height) => {
      const h = over(p);
      const mine = streaks.findIndex(([lo, hi]) => height !== undefined && height > lo && height < hi);
      const spat = (1 - smooth(0.03, 0.27 + 0.13 * Math.sin(p[2] * 3.7 + s) + 0.06 * Math.sin(p[2] * 9.1), h)) * 0.85;
      const base: Shade = joint ? [own[0] * 0.55, own[1] * 0.54, own[2] * 0.48] : own;
      const streak = joint || mine < 0 ? 0 : rubbed(p[2], mine) * (streaks[mine]?.[2] ?? 0);
      return mix3(mix3(base, [0.37, 0.27, 0.165], spat), [0.1, 0.096, 0.092], streak);
    };
    for (const row of courses(random, -0.12, W.high + 0.05, 0.17, 0.27)) {
      stones.course(into, row, [n, n], [f, f], splashed, { stretch: () => 1.55, split: 0.16, cuts: (zz) => (streaks.some((_, i) => rubbed(zz, i) > 0) ? { height: over, at: streaks.flatMap(([lo, hi]) => [lo, hi]) } : undefined) });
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
        row: [into(zz, heap + 0.02, 0.005), into(zz, 0.01 + heap * 0.5, wide * 0.42), into(zz, 0.005 + random() * 0.01, wide * 0.75), into(zz, -0.03, wide)],
        shade: [[0.3 * a, 0.22 * a, 0.135 * a], [0.38 * b, 0.285 * b, 0.18 * b], [0.44 * c, 0.35 * c, 0.22 * c], [0.32, 0.33, 0.15]],
        uv: [0, 0.42, 0.75, 1].map((k) => [zz * 8, k * wide * 8]), // so fine that a stone's lichen is only grit here
      };
    };
    let was = washed(n + 0.25);
    for (let z = n + 0.4; z < f - 0.24; z += 0.15) {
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
        // Its two edges bed down over the wall's top course, however the stone itself sits, so no light shows under it.
        return [p[0], i === 0 || i === steps ? road(zz) + W.high - 0.055 : p[1], p[2]];
      });
      const [r0, r1] = [row(z + 0.006, true), row(end - 0.006, false)];
      const lichen = random();
      const shade = r0.map((_, i): Shade => mix3(own, [0.86, 0.88, 0.55], i > 1 && i < steps - 1 ? lichen * 0.45 : 0));
      const broken = shade.map((c, i): Shade => (i === chip ? [c[0] * 1.15, c[1] * 1.13, c[2] * 1.08] : c)); // fresh stone where it has gone
      // The joint before it: lime mortar a finger wide from the one stone's edge to the next's, so there is nothing to see through.
      const lime = r0.map((_, i): Shade => { const m = 0.84 + 0.1 * Math.sin(i * 2.1 + z * 9); return [m, m * 0.95, m * 0.82]; });
      if (last) roll({ at: last, shade: lime }, { at: r0, shade: lime }, random(), 0.012);
      roll({ at: r0, shade: broken }, { at: r1, shade }, random(), end - z);
      last = r1;
      z = end;
      k++;
    }
    // Its underside where it overhangs, and the wall's core, so no light shows through a joint.
    const core0: Shade = [0.3, 0.28, 0.24];
    const bedding: Shade = [0.62, 0.58, 0.5]; // the mortar the coping sits in
    for (let i = 0; i < 12; i++) {
      const [za, zb] = [n + ((f - n) * i) / 12, n + ((f - n) * (i + 1)) / 12];
      const uvs = [[za, 0], [zb, 0], [zb, 0.6], [za, 0.6]] as const;
      const flat = (zz: number, a: number): V3 => {
        const p = cap(zz, a, 0);
        return [p[0], p[1] - 0.04, p[2]];
      };
      core.patch([flat(za, 0), flat(zb, 0), flat(zb, Math.PI), flat(za, Math.PI)], [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]], [bedding, bedding, bedding, bedding], uvs);
      for (const side of [-1, 1]) {
        const mid: Face = (zz, v, o) => out(zz, v, o - 0.25 + side * 0.02);
        core.patch([mid(za, 0, 0), mid(zb, 0, 0), mid(zb, W.high + 0.11, 0), mid(za, W.high + 0.11, 0)], Array.from({ length: 4 }, (): V3 => [side * s, 0, 0]), [core0, core0, core0, core0], uvs);
      }
    }

    // The piers the parapet ends on: squared stones on their beds, the corners alternating, under a cap with weathered sides.
    for (const e of [-1, 1]) {
      const pz = z0 + e * (W.reach + 0.12);
      const px = laneX + s * ((inner + outer) / 2 + W.splay);
      const foot = Math.min(...[-1, 1].flatMap((i) => [-1, 1].map((j) => ground(px + i * W.pier / 2, pz + j * W.pier / 2)))) - 0.24;
      const top = road(pz) + W.high + 0.24;
      const h = W.pier / 2;
      const rows = courses(random, foot, top, 0.23, 0.34);
      for (let q = 0; q < 4; q++) {
        const [cs, sn] = [Math.round(Math.cos((q * Math.PI) / 2)), Math.round(Math.sin((q * Math.PI) / 2))];
        const side: Face = (u, y, o) => [px + cs * (h + o) - sn * u, y, pz + sn * (h + o) + cs * u];
        const mudded: Tint = (p, own, joint) => {
          const spat = (1 - smooth(0.05, 0.34, p[1] - ground(p[0], p[2]))) * 0.7;
          return mix3(joint ? [own[0] * 0.45, own[1] * 0.45, own[2] * 0.4] : own, [0.3, 0.24, 0.15], spat);
        };
        rows.forEach(([y0, y1], i) => {
          const cut = (i + q) % 2 ? 0.12 : -0.12;
          stones.lay(side, [[-h, y0], [cut, y0], [cut, y1], [-h, y1]], mudded, { proud: 0.022 });
          stones.lay(side, [[cut, y0], [h, y0], [h, y1], [cut, y1]], mudded, { proud: 0.022 });
        });
        const lid: Face = (u, y, o) => [px + cs * (h + 0.07 + o) - sn * u, y, pz + sn * (h + 0.07 + o) + cs * u];
        const own: Shade = [0.98, 0.95, 0.84];
        const plain: Tint = (_, o, joint) => (joint ? [o[0] * 0.7, o[1] * 0.7, o[2] * 0.62] : o);
        stones.lay(lid, [[-h - 0.07, top], [h + 0.07, top], [h + 0.07, top + 0.1], [-h - 0.07, top + 0.1]], plain, { proud: 0.012, joint: 0, own });
        const slope: Face = (u, v, o) => [px + cs * (h + 0.07 - v) - sn * u, top + 0.1 + v * 0.36 + o, pz + sn * (h + 0.07 - v) + cs * u];
        const uvs = [[0, 0], [0.84, 0], [0.42, 0.42]] as const;
        const nrm = unit([cs * 0.36, 1, sn * 0.36]);
        stones.patch([slope(-h - 0.07, 0, 0), slope(h + 0.07, 0, 0), slope(0, h + 0.07, 0)], [nrm, nrm, nrm], [own, own, [0.86, 0.88, 0.6]], uvs);
        const under: V3 = [0, -1, 0];
        stones.patch([lid(-h - 0.07, top, 0), lid(h + 0.07, top, 0), [px, top, pz]], [under, under, under], [core0, core0, core0], uvs);
      }
    }

    // The ring of wedge-shaped stones, proud of the face, their backs uneven and the key a little longer; the jambs' quoins under it.
    const turn: Face = (a, r, o) => [laneX + s * (outer + o), middle + Math.cos(a) * r, c + Math.sin(a) * r];
    const wedges = 17;
    for (let i = 0; i < wedges; i++) {
      const [a, b] = [-sweep + (2 * sweep * i) / wedges, -sweep + (2 * sweep * (i + 1)) / wedges];
      const key = i === (wedges - 1) / 2;
      const far = radius + W.ring + (key ? 0 : random() * 0.028);
      // In the ring's own metres, or a stone's edges would be drawn in by angle.
      const bent: Face = (u, r, o) => turn(u / radius, r, o);
      stones.lay(bent, [[a * radius, radius - 0.012], [b * radius, radius - 0.012], [b * radius, far], [a * radius, far]], damp, { proud: key ? 0.08 : 0.07, even: true, rough: 0.008, cuts: flood });
    }
    const jamb: Face = (u, y, o) => [laneX + s * (outer + o), y, c + u];
    for (const e of [-1, 1]) {
      const wide = [0.4, 0.27];
      [[bed - 0.12, level - 0.05], [level - 0.05, spring]].forEach(([y0 = 0, y1 = 0], i) => {
        const w = wide[i] ?? 0.3;
        stones.lay(jamb, [[e * open, y0], [e * (open + w), y0], [e * (open + w), i ? y1 + w * (spring - middle) / open : y1], [e * open, y1]], damp, { proud: 0.07, even: true, rough: 0.012 });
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
    // The rough stones the arch's feet stand behind, sunk to their middles in the bank and the bed, where a brook leaves them: a big one and a few by it.
    const wetted: Tint = (p, own) => damp(p, [own[0] * 0.86, own[1] * 0.84, own[2] * 0.74], false);
    const turf = (x: number, zz: number): number => bankAt(span, ground, bed, s, Math.max(outer, Math.abs(x - laneX)), zz) - (Math.abs(x - laneX) > BRIDGE_CUT.to ? ground(laneX + s * BRIDGE_CUT.to, zz) - ground(x, zz) : 0);
    for (const [u, v, size, shape] of [[-1.72, 3.78, 0.74, 'block'], [-2.2, 3.72, 0.46, 'boulder'], [1.74, 3.76, 0.68, 'block'], [2.22, 3.86, 0.42, 'long'], [1.42, 4.26, 0.44, 'boulder']] as const) {
      const g = roughRock(random, shape);
      g.scale(size, size, size).rotateY(random() * 6);
      g.computeBoundingBox();
      const p = apron(u, v, 0);
      // Its flat foot goes under the lowest ground it stands on, so the bank buries its upper side and none of it hangs.
      const box = g.boundingBox ?? new THREE.Box3();
      const low = Math.min(...[box.min.x, 0, box.max.x].flatMap((dx) => [box.min.z, 0, box.max.z].map((dz) => turf(p[0] + dx * 0.8, p[2] + dz * 0.8))));
      g.translate(p[0], Math.max(low, bed) - 0.05, p[2]);
      stones.rock(g, wetted, (x, z) => turf(x, z) - 0.1);
    }
  }

  // The barrel: the soffit's stones in courses along it, the walls it springs from, and the bed between them. Damp and dark in its middle, never black.
  const deep = (p: V3): number => 0.64 + 0.3 * smooth(1.4, outer, Math.abs(p[0] - laneX));
  const soaked = dark(damp, deep);
  const soffit: Face = (x, a, o) => {
    const t = a / radius;
    const r = radius - o;
    return [laneX + x, middle + Math.cos(t) * r, archZ(laneX + x) + Math.sin(t) * r];
  };
  const [w, e] = [[-outer - 0.02, -outer - 0.02], [outer + 0.02, outer + 0.02]] as const;
  const arc = sweep * radius;
  const rows = 10;
  for (let i = 0; i < rows; i++) stones.course(soffit, [-arc + (2 * arc * i) / rows, -arc + (2 * arc * (i + 1)) / rows], w, e, soaked, { least: 0.55, most: 1.1, proud: 0.014, rough: 0.02, cuts: () => flood });
  for (const side of [-1, 1]) {
    const wall: Face = (x, y, o) => [laneX + x, y, archZ(laneX + x) + side * (open - o)];
    stones.course(wall, [bed - 0.12, level - 0.05], w, e, soaked, { least: 1.2, most: 2, proud: 0.03, split: 0 }); // under the water
    stones.course(wall, [level - 0.05, spring], w, e, soaked, { least: 0.55, most: 1.1, proud: 0.03, split: 0 });
  }
  // Rubble behind them all, close, so no light comes in through a joint.
  const packed: Shade = [0.3, 0.3, 0.2];
  const shell: V3[][] = [-1, 1].map((end) => {
    const x = end * (outer - 0.02);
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
  const silt: Shade = [0.2, 0.16, 0.1];
  for (let i = 0; i < 8; i++) {
    const [a, b] = [-outer + 0.1 + ((2 * outer - 0.2) * i) / 8, -outer + 0.1 + ((2 * outer - 0.2) * (i + 1)) / 8];
    const p = (x: number, u: number): V3 => [laneX + x, bed + 0.02, archZ(laneX + x) + u];
    core.patch([p(a, -open - 0.15), p(a, open + 0.15), p(b, open + 0.15), p(b, -open - 0.15)], Array.from({ length: 4 }, (): V3 => [0, 1, 0]), [silt, silt, silt, silt], [[a, 0], [a, 2.6], [b, 2.6], [b, 0]]);
  }

  return { stones: stones.geometry(), core: core.geometry(), plants: bridgePlants({ span, z0, level, heightAt }, random) };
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

/** What grows on the bridge and what the brook leaves against it: ivy over the north end of the west parapet, hart's-tongue ferns in the joints by the water, twigs and leaves at the arch's upstream foot. */
function bridgePlants({ span, z0, level, heightAt }: LaneBridgePlan, random: Random): THREE.BufferGeometry {
  const W = LANE_BRIDGE_WALL;
  const parts: THREE.BufferGeometry[] = [];
  const wallX = (s: number, out: number): number => span.x + s * (span.face + out);
  // The ivy: up the outer face from the ground, thickest at the pier, over the coping and hanging a little down the road's side.
  const west = (z: number): number => heightAt(span.x - span.inner + 0.1, z);
  for (let i = 0; i < 270; i++) {
    const along = random() ** 1.5 * 2.6;
    const z = z0 - W.reach - 0.3 + along;
    const bend = W.splay * smooth(W.bend, W.reach, Math.abs(z - z0));
    const top = W.high + 0.17 + (along < 0.75 ? 0.18 : 0);
    const reach = top + 0.3 - along * 0.28 - Math.max(0, along - 0.9) * (0.25 + 0.3 * Math.sin(along * 7 + 1)); // how far up and over it has got here
    const t = random() ** 0.7 * (reach + (along < 1.7 ? 0.62 : 0)) - 0.12;
    const green = 0.55 + random() * 0.5;
    const shade: Shade = [0.4 * green, 0.62 * green, 0.3 * green];
    const thick = 0.05 + random() * 0.07;
    const lean = (random() - 0.5) * 2.6;
    const pier = along < 0.72 ? 0.12 : 0;
    if (pier && t > W.high + 0.1) continue; // it stops under the pier's cap
    if (t < top) parts.push(leafCard('alder', [wallX(-1, bend + thick + pier), west(z) + t, z], unit([-0.12, 1, lean]), unit([-1, 0.35, (random() - 0.5) * 0.7]), 0.2 + random() * 0.13, shade));
    else if (t < top + 0.5) {
      const a = Math.PI * (t - top) * 2; // round the coping
      const [rise, side] = [0.17 * Math.sin(a), Math.cos(a)];
      parts.push(leafCard('alder', [wallX(-1, bend + 0.06 - (t - top) * 1.24), west(z) + W.high + rise + 0.03, z], unit([Math.sin(a) + 0.2, side, lean * 0.6]), unit([-side, Math.sin(a) + 0.25, 0.2]), 0.15 + random() * 0.08, shade));
    }
    else parts.push(leafCard('alder', [wallX(-1, bend - 0.56 - pier - thick * 0.6), west(z) + top - (t - top - 0.5) * 2.4, z], unit([0.1, -1, lean]), unit([1, 0.35, 0]), 0.2 + random() * 0.1, shade));
  }
  // Hart's-tongue ferns, each a rosette of broad straps out of one joint: in the spandrels, by the ring and up the wall, and under the arch where it is dampest.
  const { x: laneX, open, spring, crown } = span;
  const radius = (open * open + (crown - spring) ** 2) / (2 * (crown - spring));
  const fern = (x: number, y: number, z: number, out: number, size: number, leaves: number, hung = false): void => { // `hung`: from the vault, its straps out and down, or they'd go up into it
    for (let i = 0; i < leaves; i++) {
      const yaw = out + ((i + 0.5) / leaves - 0.5) * (hung ? 2 : 2.7) + (random() - 0.5) * 0.3;
      const k = 0.72 + random() * 0.4;
      const len = (0.17 + random() * 0.13) * size;
      const shade = new THREE.Color(0.62 * k, 0.86 * k, 0.5 * k);
      parts.push(strip({ x: x + (random() - 0.5) * 0.02, y: y + i * 0.006, z: z + (random() - 0.5) * 0.02, yaw, len, width: 0.056 * size, lean: hung ? 1.45 + random() * 0.35 : 0.35 + random() * 0.6, droop: hung ? 0.3 + random() * 0.2 : 0.5 + random() * 0.35, segs: 3, col: 'blade', taper: 0.88, shade }));
    }
  };
  for (const s of [-1, 1]) {
    const c = span.z + span.slope * s * span.face;
    const out = s > 0 ? 0 : Math.PI;
    for (const [dz, up, size] of [[-1.72, 0.62, 1.15], [1.76, 0.5, 1.1], [-1.98, 0.86, 0.9], [2.2, 0.8, 1], [-2.6, 0.68, 0.8], [1.5, 0.98, 0.85], [-1.2, 1.06, 0.7], [2.75, 0.95, 0.75]] as const) fern(wallX(s, 0.03), level + up, c + dz, out, size, size > 0.95 ? 8 : 6);
    for (const [inward, side, up, size] of [[0.35, -1, 0.5, 0.85], [0.75, 1, 0.56, 0.8], [1.3, -1, 0.6, 0.7], [0.25, 1, 0.42, 0.75]] as const) {
      const x = laneX + s * (span.face - inward);
      const half = Math.sqrt(radius * radius - (spring + up - (crown - radius)) ** 2);
      fern(x, spring + up, span.z + span.slope * (x - laneX) + side * (half - 0.03), side > 0 ? -Math.PI / 2 : Math.PI / 2, size, 7, true);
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
    for (let i = 0; i < 6; i++) {
      const k = 0.7 + random() * 0.45;
      const shade = new THREE.Color(0.7 * k, 0.95 * k, 0.5 * k);
      parts.push(strip({ x: x + (random() - 0.5) * 0.1, y, z: z + (random() - 0.5) * 0.2, yaw: random() * Math.PI * 2, len: tall * (0.7 + random() * 0.6), width: 0.02 + random() * 0.012, lean: 0.1 + random() * 0.4, droop: 0.2 + random() * 0.4, segs: 2, col: random() < 0.75 ? 'blade' : 'sedge', shade }));
    }
  }
  // Tufts in the mud along the road side, short and ridden over, where the verge has held on.
  for (const s of [-1, 1]) for (let z = z0 - W.reach + 0.3; z < z0 + W.reach - 0.3; z += 0.2 + random() * 0.3) {
    const splay = W.splay * smooth(W.bend, W.reach, Math.abs(z - z0));
    const x = laneX + s * (span.inner + splay - 0.17 - random() * 0.08);
    for (let i = 0; i < 5; i++) {
      const k = 0.6 + random() * 0.4;
      const [px, pz] = [x + (random() - 0.5) * 0.09, z + (random() - 0.5) * 0.2];
      parts.push(strip({ x: px, y: heightAt(px, pz) - 0.01, z: pz, yaw: random() * Math.PI * 2, len: 0.06 + random() * 0.09, width: 0.014 + random() * 0.008, lean: 0.2 + random() * 0.6, droop: 0.2 + random() * 0.4, segs: 2, col: random() < 0.6 ? 'blade' : 'sedge', shade: new THREE.Color(0.85 * k, 0.95 * k, 0.5 * k) }));
    }
  }
  // Upstream, at the north foot: a raft of twigs the last flood left, with leaves caught in it.
  const heap = { x: wallX(-1, 0.32), z: span.z - span.slope * (span.face + 0.3) - 1.18 };
  const [b0, b1] = ATLAS.deadBark;
  for (let i = 0; i < 20; i++) {
    const len = 0.3 + random() * 0.55;
    let g: THREE.BufferGeometry = new THREE.CylinderGeometry(0.005, 0.008 + random() * 0.009, len, 4, 2, true);
    const crook = g.getAttribute('position');
    const kink = (random() - 0.5) * 0.16 * len;
    for (let k = 0; k < crook.count; k++) if (Math.abs(crook.getY(k)) < 0.01) crook.setX(k, crook.getX(k) + kink);
    g = g.toNonIndexed();
    g.rotateZ(Math.PI / 2 + (random() - 0.5) * 0.5).rotateY(Math.PI / 2 + (random() - 0.5) * 1.9);
    g.translate(heap.x + (random() - 0.5) * 0.34, level - 0.02 + random() * 0.12, heap.z + (random() - 0.5) * 0.5);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, b0 + 0.004 + uv.getX(k) * (b1 - b0 - 0.008), uv.getY(k));
    const brown = 0.24 + random() * 0.22;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: uv.count }, () => [brown, brown * 0.86, brown * 0.7]).flat(), 3));
    parts.push(g);
  }
  for (let i = 0; i < 52; i++) {
    const a = random() * Math.PI * 2;
    const [r, warm] = [random() * 0.36, 0.5 + random() * 0.5];
    parts.push(leafCard('dock', [heap.x + Math.cos(a) * r * 0.8, level + 0.03 + random() * 0.1, heap.z + Math.sin(a) * r], unit([Math.cos(a * 3), 0.1, Math.sin(a * 3)]), unit([-0.2, 1, 0.1]), 0.055 + random() * 0.045, [warm * 2.6, warm * 0.75, warm * 0.9]));
  }
  for (const g of parts) for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  return mergeGeometries(parts);
}
