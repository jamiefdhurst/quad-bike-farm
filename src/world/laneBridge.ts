// The lane's bridge over the brook at Nether Thornby (#1724): one low segmental arch of stone, a wall a side in one plane from the brook's bed to its
// coping, and the barrel between them open at both ends, so the brook runs through it. Every stone is laid, not painted: a wall is a face mapped
// (along, up, out) into the world and cut into cells in courses, and each cell is one stone standing out of its joints. The road over it is the
// ground's own, which has no channel across the lane (brook.ts); beside each wall the drawn ground is cut away (`BRIDGE_CUT`, terrain.ts) and the
// stone apron here stands in its place. All numbers are metres. The road and the walls run along z, the brook (askew) along x.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATLAS, rockGeometry, strip } from './kits/nature.ts';
import type { BridgeSpan } from './brook.ts';
import type { Random } from '../core/saveData.ts';

/** The strip of ground not drawn beside each wall: from `from` to `to` m out from the lane's middle, `along` m either side of the arch's line (the whole of the channel there). */
export const BRIDGE_CUT = { from: 3, to: 4, along: 4.4 } as const;
/** The walls: `reach` m of parapet either side of the brook, `high` m over the road, bending out `splay` m from `bend` on to a pier `pier` m square; the ring's stones `ring` m deep. */
export const LANE_BRIDGE_WALL = { reach: 5.2, high: 0.93, bend: 4, splay: 0.32, pier: 0.7, ring: 0.27 } as const;

type V3 = readonly [number, number, number];
type Shade = readonly [number, number, number];
/** A face of the bridge: metres along it, up it and out of it to a point in the world. */
type Face = (u: number, v: number, out: number) => V3;
type Tint = (at: V3, stone: Shade, joint: boolean) => Shade;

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
   * no two are alike, and its edges falling back to the joint, which its neighbours share, so there is no gap between them. Ten triangles.
   */
  lay(face: Face, cell: ReadonlyArray<readonly [number, number]>, tint: Tint, { proud = 0.035, joint = 0.02, rough = 0.045, own = this.shade() }: { proud?: number, joint?: number, rough?: number, own?: Shade } = {}): void {
    const mu = cell.reduce((s, c) => s + c[0], 0) / cell.length;
    const mv = cell.reduce((s, c) => s + c[1], 0) / cell.length;
    const lift = proud * (0.7 + this.random() * 0.6);
    const inner = cell.map(([u, v]) => {
      const [du, dv] = [mu - u, mv - v];
      const l = Math.hypot(du, dv) || 1;
      const [a, b] = [Math.min(0.42, (0.016 + this.random() * rough) * 1.4 / l), Math.min(0.42, (0.016 + this.random() * rough) * 1.4 / l)];
      return [u + du * a, v + dv * b] as const;
    });
    const foot = cell.map(([u, v]) => face(u, v, -joint));
    const top = inner.map(([u, v]) => face(u, v, lift * (0.85 + this.random() * 0.3)));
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
    // An edge runs back into the wall, so its texture runs on past the joint and isn't stretched over it.
    const past = (c: readonly [number, number], i: readonly [number, number]): readonly [number, number] => [c[0] * 2 - i[0], c[1] * 2 - i[1]];
    const tops = top.map((p) => tint(p, own, false));
    const feet = foot.map((p) => tint(p, own, true));
    this.patch(top, top.map((p) => lean(p, 0.22)), tops, inner.map(at));
    for (let i = 0; i < cell.length; i++) {
      const j = (i + 1) % cell.length;
      const [a, b, c, d] = [foot[i], foot[j], top[j], top[i]];
      const [ca, cb, cc, cd] = [cell[i], cell[j], inner[j], inner[i]];
      if (!a || !b || !c || !d || !ca || !cb || !cc || !cd) continue;
      this.patch([a, b, c, d], [lean(a, 1.3), lean(b, 1.3), lean(c, 0.5), lean(d, 0.5)], [feet[i] ?? own, feet[j] ?? own, tops[j] ?? own, tops[i] ?? own], [at(past(ca, cd)), at(past(cb, cc)), at(cc), at(cd)]);
    }
  }

  /**
   * A course from `v0` to `v1`, between the ends `from` and `to` (each `u` at its foot and its top), in stones `least` to `most` m long, some of them
   * two thin ones on their beds. `keep` leaves out a stone nobody could see.
   */
  course(face: Face, [v0, v1]: readonly [number, number], from: readonly [number, number], to: readonly [number, number], tint: Tint, { least = 0.22, most = 0.6, proud = 0.035, keep = () => true, own }: { least?: number, most?: number, proud?: number, keep?: (u: number, v: number) => boolean, own?: () => Shade } = {}): void {
    if ((to[0] + to[1] - from[0] - from[1]) / 2 < 0.05) return;
    // The joints are upright between the ends: only the first stone and the last are cut to a slant, against the back of the arch's ring.
    const [first, last] = [Math.max(from[0], from[1]), Math.min(to[0], to[1])];
    const ends: Array<readonly [number, number]> = [from];
    for (let u = first; ;) {
      u += least + this.random() * (most - least);
      if (u > last - least * 0.7) break;
      ends.push([u, u]);
    }
    ends.push(to);
    for (let i = 0; i + 1 < ends.length; i++) {
      const [a, b] = [ends[i] ?? from, ends[i + 1] ?? to];
      const split = v1 - v0 > 0.16 && this.random() < 0.3 ? 0.38 + this.random() * 0.24 : 0;
      if (!keep((a[1] + b[1]) / 2, v1)) continue;
      const half = (t: readonly [number, number], k: number): number => t[0] + (t[1] - t[0]) * k;
      const rows: ReadonlyArray<readonly [number, number]> = split ? [[0, split], [split, 1]] : [[0, 1]];
      for (const [lo, hi] of rows) {
        const [y0, y1] = [v0 + (v1 - v0) * lo, v0 + (v1 - v0) * hi];
        this.lay(face, [[half(a, lo), y0], [half(b, lo), y0], [half(b, hi), y1], [half(a, hi), y1]], tint, own ? { proud, own: own() } : { proud });
      }
    }
  }

  /** A loose rock from the nature kit, tinted as the stones round it are. */
  rock(geo: THREE.BufferGeometry, tint: Tint): void {
    const g = geo.toNonIndexed();
    const [p, n, uv, c] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv'), g.getAttribute('color')];
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nrm.push(n.getX(i), n.getY(i), n.getZ(i));
      this.uv.push(uv.getX(i), uv.getY(i));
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

/** What the bridge is built from: its place, the brook's middle at the lane (`z0`), the lane's middle, the water's height there and the ground's height, to the ground's own 1 m lines. */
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
  const bed = level - 0.32;

  // What the water does to the stones: dark and green under it, a green-brown band up to where a flood stands, green in the joints above, then clean.
  const damp = (at: V3, own: Shade, joint: boolean): Shade => {
    const h = at[1] - level;
    const uneven = 0.07 * Math.sin(at[2] * 5.1 + at[0] * 2.3) + 0.05 * Math.sin(at[2] * 13 + 1);
    const wet = 1 - smooth(0.02, 0.3, h + uneven);
    const tide = 1 - smooth(0.5, 0.58, h + uneven); // to a line, as a flood leaves it
    const green = (1 - smooth(0.5, 1.5, h + uneven * 3)) * 0.5;
    let c: Shade = mix3(own, [own[0] * 0.55, own[1] * 0.68, own[2] * 0.42], green);
    c = mix3(c, [0.34, 0.33, 0.14], tide * 0.9);
    c = mix3(c, [0.13, 0.15, 0.085], wet * 0.8);
    if (!joint) return c;
    const moss = clamp01(0.5 + 0.5 * Math.sin(at[2] * 2.7 + at[1] * 3.1 + at[0])) * (1 - smooth(0.7, 2.1, h));
    return mix3([c[0] * 0.42, c[1] * 0.4, c[2] * 0.36], [0.17, 0.26, 0.07], moss * 0.85);
  };
  const dark = (tint: Tint, k: (at: V3) => number): Tint => (at, own, joint) => {
    const c = tint(at, own, joint);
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
    for (const [v0, v1] of courses(random, bed - 0.15 - road(c), -0.03)) {
      stones.course(out, [v0, v1], [n, n], [stop(v0, -1), stop(v1, -1)], damp, { keep: seen });
      stones.course(out, [v0, v1], [stop(v0, 1), stop(v1, 1)], [f, f], damp, { keep: seen });
    }
    // The string course at the road's level, then the parapet's outer face over it.
    stones.course(out, [-0.03, 0.1], [n, n], [f, f], damp, { least: 0.55, most: 0.95, proud: 0.17, own: () => [1.34 + random() * 0.1, 1.27, 1.12] });
    for (const row of courses(random, 0.1, W.high)) stones.course(out, row, [n, n], [f, f], damp);
    // The parapet's face to the road: mud thrown up its foot by the tyres, and dark scuffs at hub height where one has rubbed along it.
    const splashed: Tint = (p, own, joint) => {
      const h = p[1] - road(p[2]);
      const spat = (1 - smooth(0.04, 0.3 + 0.12 * Math.sin(p[2] * 3.7 + s), h)) * 0.8;
      const scuff = Math.max(0, Math.sin(p[2] * 1.3 + s * 2) - 0.2) * (1 - smooth(0.07, 0.2, Math.abs(h - 0.38)));
      const base: Shade = joint ? [own[0] * 0.45, own[1] * 0.45, own[2] * 0.4] : own;
      return mix3(mix3(base, [0.34, 0.25, 0.15], spat), [0.07, 0.07, 0.07], Math.min(0.85, scuff * 2));
    };
    for (const row of courses(random, -0.12, W.high)) stones.course(into, row, [n, n], [f, f], splashed);
    // Mud banked along its foot and out to the tarmac, thicker here and thinner there, in the stones' grit rather than the core's rubble.
    for (let z = n + 0.4; z < f - 0.5; z += 0.36) {
      const lip = (zz: number): readonly [number, number] => [0.17 + 0.12 * (0.5 + 0.5 * Math.sin(zz * 2.1 + s)), 0.02 + 0.05 * (0.5 + 0.5 * Math.sin(zz * 3.3 + 1))];
      const [[wa, ha], [wb, hb]] = [lip(z), lip(z + 0.36)];
      const mud: Shade = [0.4, 0.3, 0.19];
      const up: V3 = unit([-s * 0.5, 1, 0]);
      stones.patch([into(z, -0.02, wa), into(z + 0.36, -0.02, wb), into(z + 0.36, hb + 0.02, 0.01), into(z, ha + 0.02, 0.01)], [up, up, up, up], [mud, mud, mud, mud], [[z * 0.4, 0], [z * 0.4 + 0.14, 0], [z * 0.4 + 0.14, 0.1], [z * 0.4, 0.1]]);
    }

    // The coping: half-round stones, a few of them chipped at a corner and two put back in a paler stone, cut squarer.
    const cap: Face = (z, a, o) => {
      const mid = laneX + s * ((inner + outer) / 2 + splay(z));
      return [mid - Math.cos(a) * (0.31 + o), road(z) + W.high - 0.012 + Math.sin(a) * (0.17 + o), z];
    };
    let z = n + 0.05;
    let k = 0;
    while (z < f - 0.1) {
      const end = f - 0.05 - z < 0.55 ? f - 0.05 : z + 0.28 + random() * 0.14;
      const reset = k === 7 || k === (s > 0 ? 17 : 22);
      const chip = k % 9 === 4 ? 1 + Math.floor(random() * 2) : 0;
      const own: Shade = reset ? [1.28, 1.16, 0.95] : stones.shade();
      const lift = (random() - 0.5) * 0.024;
      const steps = 7;
      const row = (zz: number, first: boolean): V3[] => Array.from({ length: steps + 1 }, (_, i) => {
        const a = (Math.PI * i) / steps;
        const gone = chip && first && Math.abs(i - (chip === 1 ? 2 : 5)) < 2 ? -0.075 : 0;
        const square = reset ? 0.035 * Math.abs(Math.sin(2 * a)) : 0;
        const p = cap(zz, a, lift + gone + square);
        // Its two edges bed down over the wall's top course, however the stone itself sits, so no light shows under it.
        return [p[0], i === 0 || i === steps ? road(zz) + W.high - 0.045 : p[1], p[2]];
      });
      const [r0, r1] = [row(z + 0.008, true), row(end - 0.008, false)];
      const lichen = random();
      const tone = (i: number): Shade => mix3(own, [0.86, 0.88, 0.55], i > 1 && i < 6 ? lichen * 0.45 : 0);
      const off = random();
      for (let i = 0; i < steps; i++) {
        const [a, b, d, e] = [r0[i], r0[i + 1], r1[i + 1], r1[i]];
        if (!a || !b || !d || !e) continue;
        const nrm = (j: number): V3 => [-Math.cos((Math.PI * j) / steps), Math.sin((Math.PI * j) / steps), 0];
        stones.patch([a, b, d, e], [nrm(i), nrm(i + 1), nrm(i + 1), nrm(i)], [tone(i), tone(i + 1), tone(i + 1), tone(i)], [[off, i * 0.11], [off, (i + 1) * 0.11], [off + end - z, (i + 1) * 0.11], [off + end - z, i * 0.11]]);
      }
      const joint: Shade = [own[0] * 0.5, own[1] * 0.5, own[2] * 0.45];
      for (const [edge, dir] of [[r0, -1], [r1, 1]] as const) stones.patch(edge, edge.map((): V3 => [0, 0, dir]), edge.map(() => joint), edge.map((p) => [p[0], p[1]] as const));
      // Dark mortar down in the joint, so the sky doesn't show along it.
      for (let i = 0; i < 3; i++) {
        const bead = (zz: number, j: number): V3 => { const p = cap(zz, (Math.PI * j) / 3, -0.035); return j % 3 ? p : [p[0], p[1] - 0.09, p[2]]; };
        const nrm: V3 = [-Math.cos((Math.PI * (i + 0.5)) / 3), Math.sin((Math.PI * (i + 0.5)) / 3), 0];
        core.patch([bead(end - 0.02, i), bead(end - 0.02, i + 1), bead(end + 0.02, i + 1), bead(end + 0.02, i)], [nrm, nrm, nrm, nrm], [joint, joint, joint, joint], [[0, 0], [0.2, 0], [0.2, 0.04], [0, 0.04]]);
      }
      z = end;
      k++;
    }
    // Its underside where it overhangs, and the wall's core, so no light shows through a joint.
    const core0: Shade = [0.3, 0.28, 0.24];
    for (let i = 0; i < 12; i++) {
      const [za, zb] = [n + ((f - n) * i) / 12, n + ((f - n) * (i + 1)) / 12];
      const uvs = [[za, 0], [zb, 0], [zb, 0.6], [za, 0.6]] as const;
      const flat = (zz: number, a: number): V3 => {
        const p = cap(zz, a, 0);
        return [p[0], p[1] - 0.03, p[2]];
      };
      core.patch([flat(za, 0), flat(zb, 0), flat(zb, Math.PI), flat(za, Math.PI)], [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]], [core0, core0, core0, core0], uvs);
      for (const side of [-1, 1]) {
        const mid: Face = (zz, v, o) => out(zz, v, o - 0.25 + side * 0.02);
        core.patch([mid(za, 0, 0), mid(zb, 0, 0), mid(zb, W.high + 0.08, 0), mid(za, W.high + 0.08, 0)], Array.from({ length: 4 }, (): V3 => [side * s, 0, 0]), [core0, core0, core0, core0], uvs);
      }
    }

    // The piers the parapet ends on: squared stones on their beds, the corners alternating, under a cap with weathered sides.
    for (const e of [-1, 1]) {
      const pz = z0 + e * (W.reach + 0.12);
      const px = laneX + s * ((inner + outer) / 2 + W.splay);
      const foot = Math.min(...[-1, 1].flatMap((i) => [-1, 1].map((j) => ground(px + i * W.pier / 2, pz + j * W.pier / 2)))) - 0.12;
      const top = road(pz) + W.high + 0.24;
      const h = W.pier / 2;
      const rows = courses(random, foot, top, 0.18, 0.27);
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
      const far = radius + W.ring + (key ? 0 : (random() - 0.6) * 0.05);
      // In the ring's own metres, or a stone's edges would be drawn in by angle.
      const bent: Face = (u, r, o) => turn(u / radius, r, o);
      stones.lay(bent, [[a * radius, radius - 0.012], [b * radius, radius - 0.012], [b * radius, far], [a * radius, far]], damp, { proud: key ? 0.115 : 0.085, rough: 0.008 });
    }
    const jamb: Face = (u, y, o) => [laneX + s * (outer + o), y, c + u];
    for (const e of [-1, 1]) {
      const wide = [0.4, 0.27];
      [[bed - 0.12, level - 0.05], [level - 0.05, spring]].forEach(([y0 = 0, y1 = 0], i) => {
        const w = wide[i] ?? 0.3;
        stones.lay(jamb, [[e * open, y0], [e * (open + w), y0], [e * (open + w), i ? y1 + w * (spring - middle) / open : y1], [e * open, y1]], damp, { proud: 0.085, rough: 0.012 });
      });
    }

    // The banks beside the wall: pitched stone from the grass down to the water and across the bed, in the ground's place (`BRIDGE_CUT`).
    const apron: Face = (u, v, o) => {
      const x = laneX + s * v;
      const zz = archZ(x) + u;
      return [x, ground(laneX + s * Math.max(BRIDGE_CUT.to, v), zz) + 0.012 + o, zz];
    };
    // Up the bank the stones are grown over, and lie lower in the turf.
    const grown: Tint = (p, own, joint) => {
      const turf = smooth(1.5, 2.9, Math.abs(p[2] - archZ(p[0]))) * (joint ? 1 : 0.55 + 0.35 * Math.sin(p[2] * 7 + p[0] * 5));
      return mix3(damp(p, [own[0] * 0.62, own[1] * 0.62, own[2] * 0.55], joint), [0.2, 0.33, 0.1], clamp01(turf));
    };
    // The slabs go down into the turf at their outer edge and up the bank, so none lies on the grass like a loose slate.
    const bedded: Face = (u, v, o) => apron(u, v, o - 0.1 * smooth(3.85, 4.3, v) - 0.045 * smooth(2.2, 4, Math.abs(u)));
    // Earth under them all, so nothing shows through a joint.
    for (let u = -BRIDGE_CUT.along - 0.1; u < BRIDGE_CUT.along; u += 0.45) {
      const earth: Shade = [0.2, 0.2, 0.1];
      core.patch([apron(u, inner + 0.12, -0.05), apron(u + 0.45, inner + 0.12, -0.05), apron(u + 0.45, 4.1, -0.05), apron(u, 4.1, -0.05)], Array.from({ length: 4 }, (): V3 => [0, 1, 0]), [earth, earth, earth, earth], [[u, 0], [u + 0.45, 0], [u + 0.45, 1], [u, 1]]);
      // Where the banks close in on the arch's feet the earth stands over the bed, so it is faced down to it, or you see out under the ground between them.
      const foot = (k: number): V3 => { const top = apron(k, inner + 0.12, -0.05); return [top[0], Math.min(top[1], bed) - 0.1, top[2]]; };
      if (Math.abs(u) < open + 0.6) core.patch([foot(u), foot(u + 0.45), apron(u + 0.45, inner + 0.12, -0.05), apron(u, inner + 0.12, -0.05)], Array.from({ length: 4 }, (): V3 => [-s, 0, 0]), [earth, earth, earth, earth], [[u, 0], [u + 0.45, 0], [u + 0.45, 0.4], [u, 0.4]]);
    }
    for (let u = -BRIDGE_CUT.along - 0.15; u < BRIDGE_CUT.along + 0.1;) {
      const next = u + 0.2 + random() * 0.24;
      const split = 3.68 + random() * 0.12;
      const edge = 4.05 + random() * 0.3;
      stones.lay(bedded, [[u, outer - 0.12], [next, outer - 0.12], [next, split], [u, split]], grown, { proud: 0.035, joint: 0.03, rough: 0.07 });
      stones.lay(bedded, [[u, split], [next, split], [next, edge], [u, edge]], grown, { proud: 0.03, joint: 0.03, rough: 0.09 });
      u = next;
    }
    // Boulders where the banks meet the arch's feet, and a few in the bed.
    for (const [u, v, size] of [[-1.62, 3.75, 0.5], [1.6, 3.72, 0.46], [-1.95, 4.1, 0.36], [1.98, 4.15, 0.4], [-1.36, 4.3, 0.3], [0.55, 4.6, 0.34], [1.3, 4.75, 0.28]] as const) {
      const g = rockGeometry(random, 1);
      g.scale(size, size * 0.8, size).rotateY(random() * 6);
      const p = apron(u, v, 0);
      g.translate(p[0], p[1] - size * 0.14, p[2]);
      stones.rock(g, grown);
    }
  }

  // The barrel: the soffit's stones in courses along it, the walls it springs from, and the bed between them. Damp and dark in its middle, never black.
  const deep = (p: V3): number => 0.5 + 0.42 * smooth(1.4, outer, Math.abs(p[0] - laneX));
  const soaked = dark(damp, deep);
  const soffit: Face = (x, a, o) => {
    const t = a / radius;
    const r = radius - o;
    return [laneX + x, middle + Math.cos(t) * r, archZ(laneX + x) + Math.sin(t) * r];
  };
  const [w, e] = [[-outer - 0.02, -outer - 0.02], [outer + 0.02, outer + 0.02]] as const;
  const arc = sweep * radius;
  const rows = 13;
  for (let i = 0; i < rows; i++) stones.course(soffit, [-arc + (2 * arc * i) / rows, -arc + (2 * arc * (i + 1)) / rows], w, e, soaked, { least: 0.4, most: 0.85, proud: 0.022 });
  for (const side of [-1, 1]) {
    const wall: Face = (x, y, o) => [laneX + x, y, archZ(laneX + x) + side * (open - o)];
    for (const row of [[bed - 0.12, level - 0.05], [level - 0.05, spring]] as const) stones.course(wall, row, w, e, soaked, { least: 0.45, most: 0.9, proud: 0.03 });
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
function leafCard(col: 'alder' | 'beech' | 'oak', at: V3, up: V3, out: V3, size: number, shade: Shade): THREE.BufferGeometry {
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
  for (let i = 0; i < 330; i++) {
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
    if (t < top) parts.push(leafCard('alder', [wallX(-1, bend + thick + pier), west(z) + t, z], unit([-0.12, 1, lean]), unit([-1, 0.35, (random() - 0.5) * 0.7]), 0.2 + random() * 0.13, shade));
    else if (t < top + 0.5) parts.push(leafCard('alder', [wallX(-1, bend - (t - top) * 1.15), west(z) + top + 0.03 + thick * 0.4, z], unit([0.9, 0.15, lean]), unit([-0.1, 1, 0.2]), 0.24 + random() * 0.12, shade));
    else parts.push(leafCard('alder', [wallX(-1, bend - 0.56 - pier - thick * 0.6), west(z) + top - (t - top - 0.5) * 2.4, z], unit([0.1, -1, lean]), unit([1, 0.35, 0]), 0.2 + random() * 0.1, shade));
  }
  // The ferns, in tufts out of the joints of the face by the ring and just inside the arch.
  for (const s of [-1, 1]) {
    const c = span.z + span.slope * s * span.face;
    for (const [dz, up] of [[-1.75, 0.55], [1.78, 0.42], [-1.95, 0.95], [2.2, 0.8], [-2.55, 0.62], [1.62, 1.0]] as const) {
      const size = 0.7 + random() * 0.5;
      for (let i = 0; i < 9; i++) {
        const yaw = (s > 0 ? 0 : Math.PI) + (random() - 0.5) * 2.6;
        const shade = new THREE.Color(0.2, 0.29 + random() * 0.12, 0.11);
        parts.push(strip({ x: wallX(s, 0.01), y: level + up + random() * 0.1, z: c + dz + (i - 4) * 0.041 + random() * 0.012, yaw, len: (0.2 + random() * 0.14) * size, width: 0.05 * size, lean: 0.7 + random() * 0.4, droop: 0.55, segs: 3, col: 'blade', taper: 0.7, shade }));
      }
    }
  }
  // Upstream, at the north foot: a raft of twigs the last flood left, with leaves caught in it.
  const heap = { x: wallX(-1, 0.32), z: span.z - span.slope * (span.face + 0.3) - 1.18 };
  const [b0, b1] = ATLAS.bark;
  for (let i = 0; i < 26; i++) {
    const len = 0.3 + random() * 0.55;
    const g: THREE.BufferGeometry = new THREE.CylinderGeometry(0.005, 0.008 + random() * 0.009, len, 4, 1, true).toNonIndexed();
    g.rotateZ(Math.PI / 2 + (random() - 0.5) * 0.5).rotateY(Math.PI / 2 + (random() - 0.5) * 1.9);
    g.translate(heap.x + (random() - 0.5) * 0.34, level + 0.01 + random() * 0.13, heap.z + (random() - 0.5) * 0.5);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, b0 + 0.004 + uv.getX(k) * (b1 - b0 - 0.008), uv.getY(k));
    const brown = 0.5 + random() * 0.4;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: uv.count }, () => [brown, brown * 0.8, brown * 0.6]).flat(), 3));
    parts.push(g);
  }
  for (let i = 0; i < 52; i++) {
    const a = random() * Math.PI * 2;
    const [r, warm] = [random() * 0.36, 0.5 + random() * 0.5];
    parts.push(leafCard('beech', [heap.x + Math.cos(a) * r * 0.8, level + 0.03 + random() * 0.1, heap.z + Math.sin(a) * r], unit([Math.cos(a * 3), 0.1, Math.sin(a * 3)]), unit([-0.2, 1, 0.1]), 0.07 + random() * 0.06, [warm * 2.2, warm * 0.55, warm * 0.6]));
  }
  for (const g of parts) for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  return mergeGeometries(parts);
}
