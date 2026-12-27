// The village's pillar box, lamp post and street bench as geometry (#1546), each where streetCastings.ts has it and painted from the one sheet (streetCastingsTextures.ts). Each is about the
// middle of its foot, y up from what it stands on, its front towards +z. kits/streetFurniture.ts gives them their material.

import type { BufferGeometry } from 'three';
import {
  BENCH, BENCH_END, BENCH_FEET, BRACKET, CAP, DOOR, FLUTED, HINGES, HOOD, LAMP, LAMP_FOOT, LAMP_SHAFT, LANTERN, LOCK, PEDESTAL, PILLAR, PILLAR_OUTLINE, PLATE, PULL, SLATS, SLOT, alongDoor, glassAt, lampRadius, type Curved,
} from './streetCastings.ts';
import { CASTINGS, CASTINGS_SIZE, FRONT_PATCH, GRAINS, POST_PATCH, numberPatch, type Casting } from './streetCastingsTextures.ts';
import { onSheet, type Patch } from './shopFrontTextures.ts';
import { Skin, type Uv, type Vec } from './paintedSkin.ts';

type Point = readonly [number, number];

/** A place `u`, `v` of the way over a patch, a pixel in from its edge. */
function over(p: Patch, u: number, v: number): Uv {
  const [mu, mv] = [1 / p.w, 1 / p.h];
  return onSheet(p, CASTINGS_SIZE, Math.min(1 - mu, Math.max(mu, u)), Math.min(1 - mv, Math.max(mv, v)));
}
const on = (name: Casting) => (u: number, v: number): Uv => over(CASTINGS[name], u, v);
const [iron, dark, bolt] = [on('iron'), on('dark'), on('bolt')];

const TURN = Math.PI * 2;
/** Half of the way round and back again, so a patch meets itself behind. */
const mirrored = (f: number): number => 1 - Math.abs(1 - 2 * f);
/** Lays four corners so that they face away from `from`. */
function outward(skin: Skin, [a, b, c, d]: readonly Vec[], [ua, ub, uc, ud]: readonly Uv[], from: readonly number[]): void {
  const [p, q, r] = [[0, 1, 2].map((i) => c[i] - a[i]), [0, 1, 2].map((i) => d[i] - b[i]), [0, 1, 2].map((i) => (a[i] + b[i] + c[i] + d[i]) / 4 - from[i])]; // its two diagonals, and out to it
  const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  if (n[0] * r[0] + n[1] * r[1] + n[2] * r[2] >= 0) skin.quad(a, b, c, d, ua, ub, uc, ud);
  else skin.quad(d, c, b, a, ud, uc, ub, ua);
}

/** A corner of a ring: how far round it is (0 to 1 from the front), its place, and which row and side of its face it is on. */
interface Corner { f: number; at: Vec; row: number; side: number }
/** Rings round the middle from the foot up, `sides` to each, their radius drawn in at every other corner by `deep` where it is fluted. */
function turned(skin: Skin, rows: readonly Point[], sides: number, uv: (c: Corner) => Uv, deep: (row: number) => number = () => 0): void {
  const corner = (row: number, i: number, side: number): Corner => {
    const [out, y] = rows[row];
    const [f, r] = [i / sides, out - (i % 2 ? deep(row) : 0)];
    return { f, at: [Math.sin(f * TURN) * r, y, Math.cos(f * TURN) * r], row, side };
  };
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < sides; i++) {
    const q = [corner(k - 1, i, 0), corner(k - 1, i + 1, 1), corner(k, i + 1, 1), corner(k, i, 0)];
    const [a, b, c, d] = q.map((p) => p.at);
    const [ua, ub, uc, ud] = q.map((p) => uv({ ...p, row: k }));
    skin.quad(a, b, c, d, ua, ub, uc, ud);
  }
}

/** Four sides about (0, `z`) from the foot up, each row half its width and its height. */
function squared(skin: Skin, rows: readonly Point[], z: number, uv: (u: number, y: number, row: number) => Uv): void {
  for (let k = 1; k < rows.length; k++) {
    const [[lo, y0], [hi, y1]] = [rows[k - 1], rows[k]];
    for (let s = 0; s < 4; s++) {
      const at = (x: number, y: number, o: number): Vec => (s === 0 ? [x, y, z + o] : s === 1 ? [o, y, z - x] : s === 2 ? [-x, y, z - o] : [-o, y, z + x]);
      skin.quad(at(-lo, y0, lo), at(lo, y0, lo), at(hi, y1, hi), at(-hi, y1, hi), uv(0, y0, k), uv(1, y0, k), uv(1, y1, k), uv(0, y1, k));
    }
  }
}

/** A flat bar bent along `line` in a plane, `wide` across it and `thick` in it, its corners mitred and its ends closed. `at` places a point of the plane, and across it. */
function barred(skin: Skin, line: readonly Point[], wide: number, thick: number, at: (p: number, q: number, across: number) => Vec, from = 0): void {
  const way = (a: Point, b: Point): Point => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const rings = line.map((p, i) => {
    const [d0, d1] = [way(line[Math.max(0, i - 1)], line[Math.max(1, i)]), way(line[Math.min(line.length - 2, i)], line[Math.min(line.length - 1, i + 1)])];
    const [mx, my] = [-(d0[1] + d1[1]), d0[0] + d1[0]];
    const k = thick / ((mx * -d0[1] + my * d0[0]) || 1); // out along the mitre, so the bar keeps its thickness round a bend
    return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([n, w]) => at(p[0] + (mx * k * n) / 2, p[1] + (my * k * n) / 2, (w * wide) / 2));
  });
  let along = from;
  rings.slice(1).forEach((b, i) => {
    const a = rings[i];
    const mid = [0, 1, 2].map((k) => [...a, ...b].reduce((s, v) => s + v[k], 0) / 8);
    const next = along + Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
    const v = (s: number): number => 1 - Math.abs(1 - ((s * 1.1) % 2)); // there and back over the patch, so no bar runs off it
    for (let j = 0; j < 4; j++) {
      const n = (j + 1) % 4;
      const [u0, u1] = [0.1 + j * 0.2, 0.24 + j * 0.2];
      outward(skin, [a[j], a[n], b[n], b[j]], [iron(u0, v(along)), iron(u1, v(along)), iron(u1, v(next)), iron(u0, v(next))], mid);
    }
    along = next;
  });
  for (const [ring, other] of [[rings[0], rings[1]], [rings[rings.length - 1], rings[rings.length - 2]]]) {
    outward(skin, ring, [iron(0, 0), iron(0.08, 0), iron(0.08, 0.08), iron(0, 0.08)], [0, 1, 2].map((i) => (other[0][i] + other[2][i]) / 2));
  }
}

/** A round head standing `deep` out from `at` along `n`, `r` wide and `ry` tall, drawn in a little to its face. */
function boss(skin: Skin, at: Vec, n: Vec, { r, ry = r, deep, sides, side, face = side }: { r: number, ry?: number, deep: number, sides: number, side: (u: number, v: number) => Uv, face?: (u: number, v: number) => Uv }): void {
  const flat = Math.hypot(n[0], n[2]) || 1;
  const right: Vec = Math.abs(n[1]) > 0.99 ? [1, 0, 0] : [n[2] / flat, 0, -n[0] / flat];
  const up: Vec = [n[1] * right[2] - n[2] * right[1], n[2] * right[0] - n[0] * right[2], n[0] * right[1] - n[1] * right[0]];
  const point = (i: number, k: number, d: number): Vec => {
    const [c, s] = [Math.cos((i / sides) * TURN) * r * k, Math.sin((i / sides) * TURN) * ry * k];
    return [at[0] + right[0] * c + up[0] * s + n[0] * d, at[1] + right[1] * c + up[1] * s + n[1] * d, at[2] + right[2] * c + up[2] * s + n[2] * d];
  };
  const round = (i: number): Uv => face(0.5 + Math.cos((i / sides) * TURN) * 0.46, 0.5 + Math.sin((i / sides) * TURN) * 0.46);
  const middle: Vec = [at[0] + n[0] * deep, at[1] + n[1] * deep, at[2] + n[2] * deep];
  for (let i = 0; i < sides; i++) {
    skin.quad(point(i, 1, -0.002), point(i + 1, 1, -0.002), point(i + 1, 0.82, deep), point(i, 0.82, deep), side(0.1, 0.1), side(0.9, 0.1), side(0.9, 0.5), side(0.1, 0.5));
    skin.tri(point(i, 0.82, deep), point(i + 1, 0.82, deep), middle, round(i), round(i + 1), face(0.5, 0.5));
  }
}

/** The faces from each panel to the next in, bent round the middle in `cols` pieces, and the last one's own face in `face`. */
function curved(skin: Skin, rects: readonly Curved[], cols: number, uv: (angle: number, y: number) => Uv, face: ((u: number, v: number) => Uv) | null): void {
  const at = (angle: number, y: number, out: number): Vec => [Math.sin(angle) * out, y, Math.cos(angle) * out];
  const angle = (r: Curved, i: number): number => r.half * ((2 * i) / cols - 1);
  for (let k = 1; k < rects.length; k++) {
    const [p, q] = [rects[k - 1], rects[k]];
    const lay = (a: readonly [Curved, number, number], b: readonly [Curved, number, number], c: readonly [Curved, number, number], d: readonly [Curved, number, number]): void => {
      const [A, B, C, D] = [a, b, c, d].map(([r, i, y]) => at(angle(r, i), y, r.out));
      const [ua, ub, uc, ud] = [a, b, c, d].map(([r, i, y]) => uv(angle(r, i), y));
      skin.quad(A, B, C, D, ua, ub, uc, ud);
    };
    for (let i = 0; i < cols; i++) {
      lay([p, i, p.foot], [p, i + 1, p.foot], [q, i + 1, q.foot], [q, i, q.foot]);
      lay([q, i, q.head], [q, i + 1, q.head], [p, i + 1, p.head], [p, i, p.head]);
    }
    lay([p, 0, p.foot], [q, 0, q.foot], [q, 0, q.head], [p, 0, p.head]);
    lay([q, cols, q.foot], [p, cols, p.foot], [p, cols, p.head], [q, cols, q.head]);
  }
  const r = rects[rects.length - 1];
  for (let i = 0; i < cols; i++) {
    const [a, b] = [angle(r, i), angle(r, i + 1)];
    const of = (n: number, v: number): Uv => (face ? face(n / cols, v) : uv(angle(r, n), v ? r.head : r.foot));
    skin.quad(at(a, r.foot, r.out), at(b, r.foot, r.out), at(b, r.head, r.out), at(a, r.head, r.out), of(i, 0), of(i + 1, 0), of(i + 1, 1), of(i, 1));
  }
}

/** A thing in two: what throws its shadow, and what is too fine to be seen in one or lies on the rest, so that only half of it is drawn twice. */
export interface InTwo { body: BufferGeometry; fine: BufferGeometry }

/** The pillar box: one skin from the ground to the middle of its dome, and on it the door with its slot, hood, collection plate, lock, pull and hinges. */
export function pillarBoxGeometry(): InTwo {
  const [body, skin] = [new Skin(), new Skin()];
  const sides = 24;
  const [red, dome, band] = [on('red'), on('cap'), on('flutes')];
  const flutesTo = PILLAR_OUTLINE.findIndex(([, y]) => y === FLUTED.head);
  turned(body, PILLAR_OUTLINE, sides, ({ f, at: [x, y, z], row, side }) => {
    if (row <= 2) return iron(mirrored(f), (y + 0.15) * 2);
    if (row === flutesTo) return band(side, (y - FLUTED.foot) / (FLUTED.head - FLUTED.foot));
    if (row > flutesTo) return dome(x / (PILLAR.lip * 2) + 0.5, 0.5 - z / (PILLAR.lip * 2));
    return red(mirrored(f), (y - PILLAR.black) / (PILLAR.top - PILLAR.black));
  });
  const front = (angle: number, y: number): Uv => on('front')(alongDoor(angle) / FRONT_PATCH.w + 0.5, (y - DOOR.foot) / FRONT_PATCH.h);
  curved(skin, [{ ...DOOR, out: 0.197 }, { ...DOOR, half: DOOR.half - 0.004, foot: DOOR.foot + 0.001, head: DOOR.head - 0.001 }], 12, front, null);
  curved(skin, SLOT, 8, front, dark);
  curved(skin, HOOD, 8, front, null);
  curved(skin, PLATE, 5, front, on('plate'));
  const out = (angle: number, y: number, r: number): [Vec, Vec] => [[Math.sin(angle) * r, y, Math.cos(angle) * r], [Math.sin(angle), 0, Math.cos(angle)]];
  boss(skin, ...out(LOCK.angle, LOCK.y, DOOR.out - 0.001), { r: 0.017, deep: 0.007, sides: 10, side: bolt, face: on('lock') });
  boss(skin, ...out(PULL.angle, PULL.y, DOOR.out - 0.001), { r: 0.036, ry: 0.012, deep: 0.02, sides: 10, side: red });
  for (const y of HINGES.y) { // a knuckle in the gap at the door's left edge
    const [cx, cz] = [Math.sin(HINGES.angle) * 0.203, Math.cos(HINGES.angle) * 0.203];
    const knuckle = new Skin();
    turned(knuckle, [[0, y - 0.045], [0.011, y - 0.045], [0.011, y + 0.045], [0, y + 0.045]], 6, ({ f, at }) => red(0.4 + f * 0.1, at[1] / PILLAR.top));
    for (let i = 0; i < knuckle.pos.length; i += 3) skin.pos.push(knuckle.pos[i] + cx, knuckle.pos[i + 1], knuckle.pos[i + 2] + cz);
    skin.uv.push(...knuckle.uv);
  }
  return { body: body.geometry(0.62), fine: skin.geometry(0.62) };
}

/** A flat panel facing the road on the lamp post, stepped as `rects` go in. */
interface Flat { half: number; foot: number; head: number; out: number }
function flat(skin: Skin, rects: readonly Flat[], face: (u: number, v: number) => Uv, side: (u: number, v: number) => Uv = iron): void {
  const corners = ({ half, foot, head, out }: Flat): Vec[] => [[-half, foot, out], [half, foot, out], [half, head, out], [-half, head, out]];
  for (let k = 1; k < rects.length; k++) {
    const [p, q] = [corners(rects[k - 1]), corners(rects[k])];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      skin.quad(p[i], p[j], q[j], q[i], side(0.1, 0.2), side(0.4, 0.2), side(0.4, 0.26), side(0.1, 0.26));
    }
  }
  const [a, b, c, d] = corners(rects[rects.length - 1]);
  skin.quad(a, b, c, d, face(0, 0), face(1, 0), face(1, 1), face(0, 1));
}

/** The lamp post and all of its lantern but the glass: one shared by every post in the street. */
export function lampPostGeometry(): InTwo {
  const [body, skin] = [new Skin(), new Skin()];
  const paint = on('post');
  const uv = ({ f, at: [, y] }: Corner): Uv => paint(mirrored(f), (y - POST_PATCH.foot) / POST_PATCH.h);
  turned(body, LAMP_FOOT, 8, uv);
  turned(body, PEDESTAL.rows, LAMP.flutes * 2, uv, (row) => (row ? PEDESTAL.deep : 0));
  turned(body, LAMP_SHAFT, 8, uv);
  flat(skin, [{ half: 0.06, foot: 0.3, head: 0.6, out: 0.11 }, { half: 0.06, foot: 0.3, head: 0.6, out: 0.158 }, { half: 0.049, foot: 0.311, head: 0.589, out: 0.158 }, { half: 0.046, foot: 0.314, head: 0.586, out: 0.152 }], (u, v) => iron(0.5 + u * 0.4, 0.3 + v * 0.6)); // the door its fuse is behind
  const side = (p: number, q: number, across: number): Vec => [across, q, p];
  BRACKET.forEach(({ wide, thick, line }, i) => barred(i ? skin : body, line, wide, thick, side, i * 0.4));
  const ladder = (p: number, q: number, across: number): Vec => [p, q, across];
  barred(skin, [[-0.27, LAMP.ladder], [0.27, LAMP.ladder]], 0.02, 0.02, ladder);

  // The lantern: the tray and the drop under it, the bars at its corners, the head, and the cap with its vent up to the arm.
  const { tray, foot, head, rail, lamp, bar } = LANTERN;
  const z = LAMP.reach;
  const frame = (u: number, y: number): Uv => iron(0.1 + u * 0.8, (y - 3.2) * 1.2);
  squared(skin, [[0, tray.y - 0.04], [0.026, tray.y - 0.002], [tray.half, tray.y], [tray.half, foot.y], [foot.half - 0.012, foot.y + 0.002]], z, frame);
  squared(body, [[head.half - 0.012, head.y - 0.002], [rail.half, head.y], ...CAP], z, (u, y, row) => (row === 6 ? on('vent')(u, (y - 3.76) / 0.037) : frame(u, y)));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const ring = (h: number, y: number): Vec[] => [[1, 1], [1, 0], [0, 0], [0, 1]].map(([a, b]): Vec => [sx * (h - bar * a), y, z + sz * (h - bar * b)]);
    const [a, b] = [ring(foot.half, foot.y), ring(head.half, head.y)];
    const mid: Vec = [(a[0][0] + a[2][0] + b[0][0] + b[2][0]) / 4, (foot.y + head.y) / 2, (a[0][2] + a[2][2] + b[0][2] + b[2][2]) / 4];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; outward(skin, [a[i], a[j], b[j], b[i]], [iron(0.2, 0.1), iron(0.24, 0.1), iron(0.24, 0.5), iron(0.2, 0.5)], mid); }
  }
  const white = on('enamel');
  const inside = (h: number, y: number, up: boolean): void => { // the white enamel over the lamp and under it
    const q: Vec[] = [[-h, y, z + h], [h, y, z + h], [h, y, z - h], [-h, y, z - h]];
    const [a, b, c, d] = up ? q : [...q].reverse();
    skin.quad(a, b, c, d, white(0, 0), white(1, 0), white(1, 1), white(0, 1));
  };
  inside(foot.half - 0.01, foot.y + 0.001, true);
  inside(head.half - 0.01, head.y - 0.001, false);
  const inner = new Skin();
  const opal = on('opal');
  turned(inner, [[0.022, lamp.foot], [lamp.r, lamp.foot + 0.03], [lamp.r, lamp.head - 0.03], [0.02, lamp.head]], 6, ({ f, at }) => opal(mirrored(f), (at[1] - lamp.foot) / (lamp.head - lamp.foot)));
  turned(inner, [[0, lamp.foot + 0.002], [0.022, lamp.foot]], 6, () => opal(0.5, 0.5));
  turned(inner, [[0.02, lamp.head - 0.001], [0.02, head.y]], 5, ({ f }) => iron(f, 0.4));
  for (let i = 0; i < inner.pos.length; i += 3) skin.pos.push(inner.pos[i], inner.pos[i + 1], inner.pos[i + 2] + z);
  skin.uv.push(...inner.uv);
  return { body: body.geometry(0.75), fine: skin.geometry(0.75) };
}

/** The lantern's four panes, just inside its corner bars. */
export function lampGlassGeometry(): BufferGeometry {
  const skin = new Skin();
  const { foot, head } = LANTERN;
  squared(skin, [[glassAt(foot.y) - 0.005, foot.y], [glassAt(head.y) - 0.005, head.y]], LAMP.reach, (u, y) => [u, (y - foot.y) / (head.y - foot.y)]);
  return skin.geometry();
}

/** A post's number on its plate, `n` from 1, let into the front of the shaft. */
export function lampNumberGeometry(n: number): BufferGeometry {
  const skin = new Skin();
  const [y, r] = [LAMP.plate, lampRadius(LAMP.plate)];
  flat(skin, [{ half: 0.041, foot: y - 0.03, head: y + 0.03, out: r - 0.03 }, { half: 0.041, foot: y - 0.03, head: y + 0.03, out: r + 0.006 }], (u, v) => over(numberPatch(n), u, v));
  return skin.geometry();
}

/** The bench: two cast ends on their feet, five slats along the seat and four up the back, each bolted through at both ends, and a tie between the ends. */
export function streetBenchGeometry(): InTwo {
  const [skin, bolts] = [new Skin(), new Skin()];
  const [wood, end] = [on('timber'), on('endGrain')];
  for (const s of [-1, 1]) for (const [i, { wide, thick, line }] of BENCH_END.entries()) barred(skin, line, wide, thick, (p, q, across) => [s * BENCH.ends + across, q, p], i * 0.23);
  for (const [x, z] of BENCH_FEET) { // its feet, bolted down
    barred(skin, [[z - 0.05, -0.012], [z + 0.05, -0.012]], 0.084, 0.056, (p, q, across) => [x + across, q, p]);
    boss(bolts, [x + Math.sign(x) * 0.031, 0.016, z], [0, 1, 0], { r: 0.0085, deep: 0.008, sides: 5, side: bolt });
  }
  barred(skin, [[-BENCH.ends, 0.33], [BENCH.ends, 0.33]], 0.018, 0.018, (p, q, across) => [p, q, across + 0.01]);
  SLATS.forEach(({ z, y, wide, lean }, k) => {
    const [c, sn] = [Math.cos(lean), Math.sin(lean)];
    const [w, t, e] = [wide / 2, BENCH.slat / 2, 0.006];
    const section: Point[] = [[-w, -t], [w, -t], [w, t - e], [w - e, t], [-w + e, t], [-w, t - e]]; // its two upper edges eased
    const at = (x: number, [a, b]: Point): Vec => [x, y + a * sn + b * c, z + a * c - b * sn];
    const [half, row] = [BENCH.long / 2, k % GRAINS];
    section.forEach((p, i) => {
      const q = section[(i + 1) % section.length];
      const v = ([a, b]: Point): number => (row + 0.06 + 0.88 * (Math.abs(b) < t ? (a > 0 ? 0.97 : 0.03) : (a / w + 1) / 2)) / GRAINS;
      const [v0, v1] = [v(p), i === 1 || i === 5 ? v(p) + 0.03 : v(q)];
      outward(skin, [at(-half, p), at(half, p), at(half, q), at(-half, q)], [wood(0, v0), wood(1, v0), wood(1, v1), wood(0, v1)], [0, y, z]);
    });
    for (const s of [-1, 1]) {
      const [p0, p1, p2, p3, p4, p5] = section.map((p) => at(s * half, p));
      const mid: Vec = [0, y, z];
      outward(skin, [p0, p1, p2, p5], [end(0, 0), end(1, 0), end(1, 0.8), end(0, 0.8)], mid);
      outward(skin, [p5, p2, p3, p4], [end(0, 0.8), end(1, 0.8), end(0.9, 1), end(0.1, 1)], mid);
      boss(bolts, at(s * BENCH.ends, [0, t]), [0, c, -sn], { r: 0.0115, deep: 0.007, sides: 5, side: bolt });
    }
  });
  return { body: skin.geometry(0.6), fine: bolts.geometry(0.6) };
}
