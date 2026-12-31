import type { Point } from './carSkin.ts';
import type { Panel } from './skinPanels.ts';
import { TOR_ARCH, TOR_BONNET, TOR_CAB, TOR_DOOR, TOR_END, TOR_FILLER, TOR_FRONT, TOR_LAMPS, TOR_ROOF, TOR_SCREEN, TOR_SIDE, TOR_WING, cabX, screenZ } from './torBody.ts';

// The Tor's panels (#2345). A Tor is flat aluminium sheet with its edges folded, so its panels aren't cut from one curved skin as the Finch's and the
// Crag's are (skinPanels.ts): each is a flat outline, or a sheet rolled one way, with its edge turned in by the thickness of the fold. Neighbours along a
// shut line stop short of it by `GAP` each and have the dark behind them. Every piece is the left side's, in the model's own frame; the right's is its mirror.

type Flat = readonly [number, number];
type Loop = readonly Flat[];

/** Half a shut line's width, and how deep a panel's edge is turned in. */
export const GAP = 0.003;
export const FOLD = 0.016;

const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const less = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Point): Point => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Triangles over a flat outline (anticlockwise or not) by clipping ears, as three does for its shapes; here so this file stays plain numbers. */
function ears(loop: Loop): number[] {
  const area = loop.reduce((s, p, i) => { const q = loop[(i + 1) % loop.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const left = loop.map((_, i) => i);
  if (area < 0) left.reverse();
  const turn = (a: Flat, b: Flat, c: Flat) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const out: number[] = [];
  while (left.length > 2) {
    let best = -1;
    let bestShape = -1;
    for (let i = 0; i < left.length; i++) {
      const [a, b, c] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]].map((k) => loop[k]);
      const t = turn(a, b, c);
      if (t <= 1e-10) continue;
      if (left.some((k) => { const p = loop[k]; return p !== a && p !== b && p !== c && turn(a, b, p) >= -1e-12 && turn(b, c, p) >= -1e-12 && turn(c, a, p) >= -1e-12; })) continue;
      const shape = t / ((c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2 + 1e-9); // the fattest first, so no long slivers
      if (shape > bestShape) [best, bestShape] = [i, shape];
    }
    if (best < 0) best = 0; // (points in a line: nothing to fill)
    const n = left.length;
    out.push(left[(best + n - 1) % n], left[best], left[(best + 1) % n]);
    left.splice(best, 1);
  }
  return out;
}

/** Turns every triangle to face the way its points' normals do. */
function facing(p: Panel): Panel {
  const at = (i: number): Point => [p.position[i * 3], p.position[i * 3 + 1], p.position[i * 3 + 2]];
  const index: number[] = [];
  for (let i = 0; i < p.index.length; i += 3) {
    const [a, b, c] = p.index.slice(i, i + 3);
    const n = cross(less(at(b), at(a)), less(at(c), at(a)));
    if (Math.hypot(...n) < 1e-10) continue;
    const sum = (k: number) => p.normal[a * 3 + k] + p.normal[b * 3 + k] + p.normal[c * 3 + k];
    const want: Point = [sum(0), sum(1), sum(2)];
    index.push(...(dot(n, want) >= 0 ? [a, b, c] : [a, c, b]));
  }
  return { ...p, index };
}

/** A flat outline as a sheet, put where `at` says, facing `out`. */
export function flat(loop: Loop, at: (u: number, v: number) => Point, out: Point): Panel {
  return facing({ position: loop.flatMap(([u, v]) => at(u, v)), normal: loop.flatMap(() => out), index: ears(loop) });
}

/** A sheet over lines of points, each with as many as the next, lit as one curve; `out` is roughly the way it faces at a point. */
export function sheet(lines: readonly (readonly Point[])[], out: (p: Point) => Point): Panel {
  const n = lines[0].length;
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  lines.forEach((line, l) => line.forEach((p, i) => {
    const ring = n > 3 && Math.hypot(...less(line[0], line[n - 1])) < 1e-9; // one that comes back to where it began is lit on across the join
    const along = less(line[i + 1 < n ? i + 1 : ring ? 1 : i], line[i ? i - 1 : ring ? n - 2 : 0]);
    const over = less(lines[Math.min(lines.length - 1, l + 1)][i], lines[Math.max(0, l - 1)][i]);
    let m = unit(cross(along, over));
    if (Math.hypot(...cross(along, over)) < 1e-9) m = unit(out(p));
    if (dot(m, out(p)) < 0) m = [-m[0], -m[1], -m[2]];
    position.push(...p);
    normal.push(...m);
    if (l && i) index.push((l - 1) * n + i - 1, (l - 1) * n + i, l * n + i, (l - 1) * n + i - 1, l * n + i, l * n + i - 1);
  }));
  return facing({ position, normal, index });
}

/** The edge of a sheet turned in: a flat strip from each side of a line to the same line moved by `by`, facing away from `from`. */
export function fold(line: readonly Point[], by: Point, from: Point): Panel {
  const out: Panel = { position: [], normal: [], index: [] };
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    let n = unit(cross(less(b, a), by));
    if (dot(n, less(a, from)) < 0) n = [-n[0], -n[1], -n[2]];
    const at = out.position.length / 3;
    for (const p of [a, b, b.map((v, k) => v + by[k]), a.map((v, k) => v + by[k])]) out.position.push(...p);
    for (let k = 0; k < 4; k++) out.normal.push(...n);
    out.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  return facing(out);
}

/** The edge of a hole turned in: as `fold`, facing in over the hole. */
export function reveal(line: readonly Point[], by: Point): Panel {
  const mean = (k: 0 | 1 | 2) => line.reduce((s, p) => s + p[k] / line.length, 0);
  return turnedRound(fold(line, by, [mean(0), mean(1), mean(2)]));
}
/** A panel facing the other way. */
export const turnedRound = (p: Panel): Panel => ({ position: p.position, normal: p.normal.map((v) => -v), index: p.index.map((_, i) => p.index[i - (i % 3) + [0, 2, 1][i % 3]]) });

/** Pieces as one. */
export function all(...parts: readonly Panel[]): Panel {
  const out: Panel = { position: [], normal: [], index: [] };
  for (const p of parts) {
    const at = out.position.length / 3;
    out.position.push(...p.position);
    out.normal.push(...p.normal);
    out.index.push(...p.index.map((i) => i + at));
  }
  return out;
}

/** A rounded oblong's outline between two corners, `steps` to a corner. */
export function oblong(u0: number, v0: number, u1: number, v1: number, r: number, steps = 3): Flat[] {
  const out: Flat[] = [];
  for (const [cu, cv, from] of [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 1], [u0 + r, v0 + r, 2], [u1 - r, v0 + r, 3]]) {
    for (let i = 0; i <= steps; i++) {
      const a = ((from + i / steps) * Math.PI) / 2;
      out.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]);
    }
  }
  return out;
}

/**
 * What is left of a four-cornered outline round a hole: each of the hole's points joined to the outline's edge straight out from the middle, with the
 * outline's own corners kept. `at` puts it on the body (a curve is followed by `rows` lines between the two), `out` is roughly which way it faces.
 */
export function round(outer: Loop, hole: Loop, at: (u: number, v: number) => Point, out: (p: Point) => Point, rows = 1): Panel {
  const mid = hole.reduce((s, p): [number, number] => [s[0] + p[0] / hole.length, s[1] + p[1] / hole.length], [0, 0]);
  const edge = hole.map(([u, v]): [number, number] => {
    let far = Infinity;
    const d = [u - mid[0], v - mid[1]];
    outer.forEach((a, i) => {
      const b = outer[(i + 1) % outer.length];
      const e = [b[0] - a[0], b[1] - a[1]];
      const den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-12) return;
      const t = ((a[0] - mid[0]) * e[1] - (a[1] - mid[1]) * e[0]) / den;
      const s = ((a[0] - mid[0]) * d[1] - (a[1] - mid[1]) * d[0]) / den;
      if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) far = Math.min(far, t);
    });
    return [mid[0] + d[0] * far, mid[1] + d[1] * far];
  });
  for (const c of outer) { // the nearest point goes to each corner
    let best = 0;
    edge.forEach((p, i) => { if (Math.hypot(p[0] - c[0], p[1] - c[1]) < Math.hypot(edge[best][0] - c[0], edge[best][1] - c[1])) best = i; });
    edge[best] = [c[0], c[1]];
  }
  const ring = (t: number) => [...hole, hole[0]].map((h, i): Point => { const e = edge[i % hole.length]; return at(h[0] + (e[0] - h[0]) * t, h[1] + (e[1] - h[1]) * t); });
  const lines = Array.from({ length: rows + 1 }, (_, i) => ring(i / rows));
  if (rows > 1) return sheet(lines, out);
  const n = out(lines[0][0]);
  return facing({ position: lines.flat(2), normal: lines.flat().flatMap(() => n), index: hole.flatMap((_, i) => { const m = hole.length + 1; return [i, i + 1, m + i + 1, i, m + i + 1, m + i]; }) });
}

/** A ring's points put on the body, closed. */
export const ringAt = (loop: Loop, at: (u: number, v: number) => Point): Point[] => [...loop, loop[0]].map(([u, v]) => at(u, v));

// The body's side ------------------------------------------------------------------------

const S = TOR_SIDE;
/** The side's section above its flat: [out, up], over the shoulder and up to the capping. */
export const SHOULDER: Flat[] = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): Flat => {
  const a = t * Math.PI * 0.5;
  return [S.in + (S.x - S.in) * Math.cos(a) ** 0.9, S.turn + (S.neck - S.turn) * Math.sin(a) ** 0.9];
});
export const SIDE_TOP = 1.238; // under the capping
/** How far out the body's side is at height y. */
export function sideX(y: number): number {
  if (y <= S.turn) return S.x;
  for (let i = 0; i + 1 < SHOULDER.length; i++) if (y <= SHOULDER[i + 1][1]) return SHOULDER[i][0] + ((SHOULDER[i + 1][0] - SHOULDER[i][0]) * (y - SHOULDER[i][1])) / (SHOULDER[i + 1][1] - SHOULDER[i][1]);
  return S.in;
}
const outward: Point = [1, 0, 0];

const TO_TOP: readonly Flat[] = [...SHOULDER, [S.in, SIDE_TOP]];
/** A length of the body's side from `z0` back to `z1` (z0 ahead), its foot given by points from the front to the back, with its three free edges turned in. */
function flank(z0: number, z1: number, foot: Loop, edges: { front?: boolean; back?: boolean } = {}): Panel {
  const low: Flat[] = [[z0, S.turn], ...foot, [z1, S.turn]];
  const rolled = sheet(TO_TOP.map(([x, y]) => [z0, z1].map((z): Point => [x, y, z])), (p) => (p[1] < S.neck - 0.001 ? [1, 0.6, 0] : outward));
  const up = (z: number): Point[] => TO_TOP.map(([x, y]) => [x, y, z]);
  const middle: Point = [S.x, 0.95, (z0 + z1) / 2];
  const parts = [flat(low, (z, y) => [S.x, y, z], outward), rolled, fold(foot.map(([z, y]): Point => [S.x, y, z]), [-FOLD, 0, 0], middle)];
  if (edges.front !== false) parts.push(fold([[S.x, foot[0][1], z0], ...up(z0)], [-FOLD, 0, 0], middle));
  if (edges.back !== false) parts.push(fold([[S.x, foot[foot.length - 1][1], z1], ...up(z1)], [-FOLD, 0, 0], middle));
  return all(...parts);
}

// The wing: a box with its outer edges rolled, the front in one piece with the side and the top.
function wing(): Panel {
  const W = TOR_WING;
  const [r, face] = [W.roll, TOR_FRONT.wingFace];
  const cut = TOR_ARCH.front.filter(([, y]) => y >= S.foot);
  const foot: Flat[] = [[face - r, W.bottom], ...cut, [W.rear + GAP, S.foot]];
  const high = W.top - r;
  const side = flat([[face - r, high], ...foot, [W.rear + GAP, high]], (z, y) => [S.x, y, z], outward);
  const [a0, b0, y0, y1] = TOR_LAMPS.recess;
  const front = round([[S.x - r, high], [W.inner, high], [W.inner, W.bottom], [S.x - r, W.bottom]], oblong(a0, y0, b0, y1, 0.035), (x, y) => [x, y, face], () => [0, 0, 1]);
  const quarter = [0, 1, 2, 3, 4].map((i) => (i / 4) * (Math.PI / 2));
  const post = sheet(quarter.map((a) => [W.bottom, high].map((y): Point => [S.x - r + r * Math.cos(a), y, face - r + r * Math.sin(a)])), (p) => [p[0] - S.x + r, 0, p[2] - face + r]);
  // Up over the edge: the same quarter turn along the side, round the corner and along the front.
  const plan: { p: Flat; n: Flat }[] = [{ p: [S.x - r, W.rear + GAP], n: [1, 0] }, ...quarter.map((a): { p: Flat; n: Flat } => ({ p: [S.x - r, face - r], n: [Math.cos(a), Math.sin(a)] })), { p: [W.inner, face - r], n: [0, 1] }];
  const over = sheet(quarter.map((t) => plan.map(({ p, n }): Point => [p[0] + n[0] * r * Math.cos(t), high + r * Math.sin(t), p[1] + n[1] * r * Math.cos(t)])), (p) => [p[0] - S.x + r + 1e-4, p[1] - high + 1e-3, p[2] - face + r > 0 ? p[2] - face + r : 0]);
  const top = flat([[S.x - r, W.rear + GAP], [S.x - r, face - r], [W.inner, face - r], [W.inner, W.rear + GAP]], (x, z) => [x, W.top, z], [0, 1, 0]);
  const hem: Point[] = foot.map(([z, y]) => [S.x, y, z]);
  const well = ringAt(oblong(a0, y0, b0, y1, 0.035), (x, y) => [x, y, face]);
  const [p0, p1, q0, q1] = TOR_LAMPS.plate;
  const plate = oblong(p0, q0, p1, q1, 0.05);
  const proud = 0.007; // the pressed plate the lamps stand on
  const whole = all(side, front, post, over, top, fold(hem, [-FOLD, 0, 0], [S.x, 1.0, 1.0]),
    fold([[S.x, S.foot, W.rear + GAP], [S.x, high, W.rear + GAP]], [-FOLD, 0, 0], [S.x, 0.9, 1]),
    fold([[W.inner, W.bottom, face], [S.x - r, W.bottom, face]], [0, 0, -FOLD], [0.6, 0.9, face]),
    reveal(well.map((q): Point => [q[0], q[1], face + proud]), [0, 0, -0.014 - proud]),
    sheet([oblong(a0, y0, b0, y1, 0.035), plate].map((l) => ringAt(l, (x, y) => [x, y, face + proud])), () => [0, 0, 1]), fold(ringAt(plate, (x, y) => [x, y, face + proud]), [0, 0, -proud - 0.001], [0.57, 0.9, face]),
    flat(oblong(a0 - 0.004, y0 - 0.004, b0 + 0.004, y1 + 0.004, 0.037), (x, y) => [x, y, face - 0.013], [0, 0, 1]),
    flat([[W.bottom, face], ...quarter.map((t): Flat => [high + r * Math.sin(t) - 0.002, face - r + r * Math.cos(t)]), [W.top - 0.002, 1.3], [W.bottom, 1.3]], (y, z) => [W.inner, y, z], [-1, 0, 0])); // its inner end, seen beside the grille
  // Its outer face comes in a little towards the front.
  const P = whole.position;
  for (let i = 0; i < P.length; i += 3) {
    const [u, w] = [(P[i] - 0.75) / (S.x - 0.75), (P[i + 2] - W.rear) / (face - W.rear)];
    if (u > 0) P[i] -= W.taper * u * Math.min(1, Math.max(0, w));
  }
  return whole;
}

/** The shadow line round the plate pressed in a wing's face, which its few millimetres don't show from every side. */
function lampSeams(): Panel {
  const { plate: [p0, p1, q0, q1] } = TOR_LAMPS;
  const loop = oblong(p0, q0, p1, q1, 0.05);
  const face = TOR_FRONT.wingFace;
  return sheet([0, 0.0045].map((by) => ringAt(loop, (x, y) => [x + Math.sign(x - (p0 + p1) / 2) * by, y + Math.sign(y - (q0 + q1) / 2) * by, face + 0.0012])), () => [0, 0, 1]);
}

// The bonnet: a lid with its edges rolled over, wider at the back.
function bonnet(): Panel {
  const B = TOR_BONNET;
  const half = (z: number) => B.halfBack + ((B.halfFront - B.halfBack) * (z - B.back)) / (B.front - B.back);
  const height = (u: number, z: number) => B.edge + (B.crown - B.edge) * (1 - Math.abs(u) ** 2.6) - 0.012 * Math.max(0, (z - 1.18) / 0.22) ** 2;
  const zs = [B.back, 0.7, 1.0, 1.25, B.front - 0.08, B.front - 0.035];
  const us = [0, 0.25, 0.5, 0.7, 0.85, 0.94, 1];
  // One line from the middle out to the edge, down round it; the front corner is drawn in by a quarter circle.
  const corner = (z: number) => { const d = Math.max(0, z - (B.front - 0.075)); return 0.075 - Math.sqrt(Math.max(0, 0.075 ** 2 - d ** 2)); };
  const line = (z: number): Point[] => {
    const w = half(z) - corner(z) * 0.8;
    return [...us.map((u): Point => [u * (w - 0.012), height(u, z), z]), [w - 0.003, B.edge - 0.012, z], [w, B.edge - 0.028, z], [w, B.foot, z]];
  };
  const lines = zs.map(line);
  // The front: rolled over and down to its lip.
  const last = line(B.front - 0.035);
  for (const [dz, dy] of [[0.022, -0.008], [0.032, -0.02], [0.035, -0.036], [0.034, -0.058]]) lines.push(last.map((p): Point => [p[0] * (1 - dz * 0.35), Math.min(p[1], Math.max(B.foot + 0.012, p[1] + dy)), p[2] + dz * (1 - 0.35 * (p[0] / last[9][0]) ** 6)]));
  for (const l of lines) for (const p of l) p[2] -= 0.035 * (Math.abs(p[0]) / B.halfFront) ** 4 * Math.min(1, Math.max(0, (p[2] - 1.1) / 0.25)); // its front edge is bowed: the corners stand back
  const whole = lines.map((l) => [...l.slice(1).reverse().map((p): Point => [-p[0], p[1], p[2]]), ...l]); // from one side over the middle to the other
  const back = whole[0];
  return all(sheet(whole, (p) => [Math.abs(p[0]) > 0.4 ? Math.sign(p[0]) * (Math.abs(p[0]) - 0.4) * 4 : 0, 1, p[2] > B.front - 0.04 ? (p[2] - B.front + 0.04) * 60 : 0]), fold(back, [0, -0.02, 0], [0, 1.2, 1]));
}

// The cab over the capping -----------------------------------------------------------------

const C = TOR_CAB;
const PILLAR = TOR_DOOR.rear - 0.006;
/** A point on the cab's side and back at a distance `s` round it from the door's back edge, at height y. */
export function onCab(s: number, y: number): Point {
  const x = cabX(y);
  const r = C.corner;
  const run = PILLAR - (C.rear + r); // along the side to the corner
  if (s <= run) return [x, y, PILLAR - s];
  const arc = (r * Math.PI) / 2;
  if (s <= run + arc) { const a = (s - run) / r; return [x - r + r * Math.cos(a), y, C.rear + r - r * Math.sin(a)]; }
  return [x - r - (s - run - arc), y, C.rear];
}
/** The distance round the cab to a point `x` across its back at height y. */
const roundTo = (x: number, y: number) => PILLAR - (C.rear + C.corner) + (C.corner * Math.PI) / 2 + cabX(y) - C.corner - x;

export interface TorPanels { [name: string]: Panel }

let made: TorPanels | null = null;
/** Every panel, cut once. */
export function torPanels(): TorPanels {
  if (made) return made;
  const D = TOR_DOOR;
  const p: TorPanels = {};
  p.wing = wing();
  p.bonnet = bonnet();
  p.lampSeams = lampSeams();
  p.pillar = all(flank(TOR_WING.rear - GAP, D.hinge + GAP, [[TOR_WING.rear - GAP, S.foot], [D.hinge + GAP, S.foot]]),
    flat([[0.75, 1.03], [S.x, 1.03], ...SHOULDER, [S.in, SIDE_TOP], [0.75, SIDE_TOP]], (x, y) => [x, y, TOR_WING.rear - GAP - 0.004], [0, 0, 1])); // closed across to the bulkhead over the wing
  p.door = flank(D.hinge - GAP, D.rear + GAP, [[D.hinge - GAP, S.foot + GAP], [D.rear + GAP, S.foot + GAP]]);
  // The tub's side in one piece from the door to the tail, its arch cut in it.
  const rear = TOR_ARCH.rear.filter(([, y], i) => y >= S.foot || i > 4);
  const tail: Flat[] = [[-1.74, 0.574], [TOR_END, 0.618]];
  p.tub = flank(D.rear - GAP, TOR_END, [[D.rear - GAP, S.foot], ...rear, ...tail], { back: false });
  // The offside's has the filler let in to it, so it is in three: ahead of the hole, below it (the filler's plate laps over its edges) and behind it.
  const [f0, f1, fy] = [TOR_FILLER.z + TOR_FILLER.half, TOR_FILLER.z - TOR_FILLER.half, TOR_FILLER.y0];
  const cutAt = rear.findIndex(([z]) => z < f1);
  const [u, v] = [rear[cutAt - 1], rear[cutAt]];
  const onArch: Flat = [f1, u[1] + ((v[1] - u[1]) * (f1 - u[0])) / (v[0] - u[0])];
  p.tubRight = all(flank(D.rear - GAP, f0, [[D.rear - GAP, S.foot], [f0, S.foot], [f0, fy]], { back: false }), flank(f1, TOR_END, [[f1, fy], onArch, ...rear.slice(cutAt), ...tail], { front: false, back: false }),
    flat([[f0, fy], [f0, S.foot], ...rear.slice(0, cutAt), onArch, [f1, fy]], (z, y) => [S.x, y, z], outward), fold([[f0, S.foot], ...rear.slice(0, cutAt), onArch].map(([z, y]): Point => [S.x, y, z]), [-FOLD, 0, 0], [S.x, 0.95, f0]));
  // The sill under the door, from arch to arch.
  const sill: Flat[] = [...TOR_ARCH.front.filter(([, y]) => y < S.foot + 0.001).map(([z, y]): Flat => [z, Math.min(y, S.foot - GAP)]), ...TOR_ARCH.rear.slice(0, 3).map(([z, y]): Flat => [z, Math.min(y, S.foot - GAP)])];
  p.sill = all(flat(sill, (z, y) => [S.x, y, z], outward), fold([...sill, sill[0]].map(([z, y]): Point => [S.x, y, z]), [-FOLD * 2, 0, 0], [S.x, 0.58, 0]));

  // The door's top: a frame round the two panes, its front edge raked with the screen's.
  const front = (y: number) => screenZ(y) - 0.05;
  const top: Flat[] = [[front(D.top), D.top], [D.rear + GAP, D.top], [D.rear + GAP, D.y1], [front(D.y1), D.y1]];
  const G = D.glass;
  const pane: Flat[] = [[front(G.y1) - 0.044, G.y1], [G.back, G.y1], [G.back, G.y0], [front(G.y0) - 0.044, G.y0]];
  const onTop = (off: number) => (z: number, y: number): Point => [cabX(y) + off, y, z];
  const lean = unit([1, 0.052, 0]);
  p.doorTop = all(round(top, dense(pane), onTop(0), () => lean), fold(ringAt(top, onTop(0)), [-0.028, 0, 0], [0.75, 1.5, -0.2]), reveal(ringAt(pane, onTop(0)), [-0.028, 0, 0]));
  p.doorTopInner = round(top, dense(pane), onTop(-0.028), () => [-1, 0, 0]);
  p.doorGlass = flat(pane, onTop(-0.014), lean);

  // The cab: from the door's back edge round the corner to the back window's frame, with the curved window in it.
  const K = C.window;
  const loop = oblong(PILLAR - K.z, K.y0, roundTo(K.x, 1.5), K.y1, 0.05, 4);
  const holes = spacedLoop(loop, 0.045);
  const endS = roundTo(C.back.half - 0.004, 1.5);
  const face = (q: Point): Point => [q[2] > C.rear + 0.02 ? 1 : q[0] - 0.66, 0, q[2] < C.rear + C.corner ? -1 : 0];
  p.cab = all(round([[0, 1.24], [endS, 1.24], [endS, C.top], [0, C.top]], holes, onCab, face, 2), fold([onCab(0, 1.24), onCab(0, C.top)], [-0.03, 0, 0], [0.7, 1.5, -0.6]));
  const [g0, g1] = [PILLAR - K.z - 0.004, roundTo(K.x, 1.5) + 0.004];
  p.cornerGlass = sheet([-1, 1].map((end) => Array.from({ length: 13 }, (_, i) => { // cut to the hole's round corners
    const u = g0 + ((g1 - g0) * i) / 12;
    const near = Math.max(0, 0.05 - Math.min(u - g0, g1 - u));
    const cut = 0.05 - Math.sqrt(0.05 ** 2 - near ** 2);
    return inward(onCab(u, end < 0 ? K.y0 - 0.004 + cut : K.y1 + 0.004 - cut), 0.006);
  })), face);
  p.cornerRubber = rubber(holes, onCab, face, 0.016, 0.007);
  p.cornerSeal = turnedRound(rubber(holes, onCab, face, 0.02, -0.012)); // its inside, gripping the panel's back

  // Everything a slit would show through to: the dark behind the shut lines, 2 cm in.
  const dark = (z: number, y0: number, y1: number): Panel => sheet([y0, 0.9, S.turn - 0.02, S.neck, y1].filter((y) => y <= y1).map((y) => [z + 0.022, z - 0.022].map((q): Point => [sideX(y) - FOLD - 0.002, y, q])), () => outward);
  p.dark = all(dark(TOR_WING.rear, S.foot, 1.04), dark(D.hinge, S.foot, 1.235), dark(D.rear, S.foot, 1.235), flat([[0.58, 0.59], [-0.7, 0.59], [-0.7, 0.64], [0.58, 0.64]], (z, y) => [S.x - FOLD - 0.006, y, z], outward),
    sheet([1.235, D.top + 0.02].map((y) => [0.022, -0.03].map((q): Point => [cabX(y) - 0.032, y, D.rear + q])), () => outward));
  made = p;
  return p;
}

/** A point moved in towards the cab's middle. */
function inward(q: Point, by: number): Point {
  const c: Point = [0.62, q[1], -0.6];
  const d = unit([q[0] - c[0], 0, q[2] - c[2]]);
  return [q[0] - d[0] * by, q[1], q[2] - d[2] * by];
}
/** An outline with a point at least every `step`. */
export function spacedLoop(loop: Loop, step: number): Flat[] {
  return loop.flatMap((a, i) => {
    const b = loop[(i + 1) % loop.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    return Array.from({ length: n }, (_, k): Flat => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
}
/** A four-cornered hole with a point in the middle of each edge too, so what is round it has no slivers. */
const dense = (loop: Loop) => spacedLoop(loop, 0.2);

/** A rubber lying round a window: a low rounded strip `wide` across and `proud` of the skin. */
export function rubber(loop: Loop, at: (u: number, v: number) => Point, out: (p: Point) => Point, wide: number, proud: number): Panel {
  const mid = loop.reduce((s, q): [number, number] => [s[0] + q[0] / loop.length, s[1] + q[1] / loop.length], [0, 0]);
  const line = (d: number, up: number) => [...loop, loop[0]].map(([u, v]): Point => {
    const [du, dv] = [u - mid[0], v - mid[1]];
    const l = Math.max(Math.abs(du), Math.abs(dv)) || 1;
    const q = at(u + (du / l) * d, v + (dv / l) * d);
    const n = unit(out(q));
    return [q[0] + n[0] * up, q[1] + n[1] * up, q[2] + n[2] * up];
  });
  return sheet([line(-wide * 0.45, -0.01), line(-wide * 0.35, proud), line(wide * 0.45, proud), line(wide * 0.6, -0.002)], out);
}

/** The roof's edge in rings from the gutter in: [in from the edge, up]. The front's slope is longer. Inside the last of them it is one shallow crown, with no ridge. */
const DOME: readonly Flat[] = [[0, 0], [0.004, 0.016], [0.013, 0.033], [0.029, 0.05], [0.052, 0.068], [0.086, 0.086], [0.136, 0.104], [0.21, 0.12]];
/** One ring of the roof, `d` in from the gutter's edge and `h` over it, its corners round. */
const roofRing = (by: number, steps: number) => ([d, h]: Flat): Point[] => {
  const R = TOR_ROOF;
  const inX = d + by;
  const [zf, zb] = [R.z0 - by - d * 1.35, R.z1 + by + d];
  const w = Math.max(0.02, R.w / 2 - inX);
  const zMid = (R.z0 + R.z1) / 2 - 0.05;
  const [f, b] = [Math.max(zMid + 0.02, zf), Math.min(zMid - 0.02, zb)];
  const r = Math.min(0.11, w * 0.6, (f - b) * 0.45);
  const out: Point[] = [];
  for (const [cx, cz, from] of [[w - r, f - r, 1], [-w + r, f - r, 2], [-w + r, b + r, 3], [w - r, b + r, 4]]) for (let i = 0; i <= steps; i++) {
    const a = ((from + i / steps - 1) * Math.PI) / 2;
    out.push([cx + r * Math.cos(a), R.y + h - by, cz + r * Math.sin(a)]);
  }
  return [...out, out[0]];
};

/** The rail round the top of the cab, in the body's colour, which the roof is bolted down on, down to the doors' tops. */
export function cabRail(steps = 4): Panel {
  const foot = roofRing(0, steps)([0.013, -0.0395]).map(([x, y, z]): Point => [x, z > 0.1 ? y - 0.0135 : y, z]); // lower at the front, over the top of the screen's frame
  return sheet([foot, roofRing(0, steps)([0.013, 0.004])], (q) => [q[0], 0, (q[2] + 0.3) * 1.6]);
}

/** Its inside: the header over the screen and the rail each door shuts against. */
export function cabHeader(): Panel {
  return sheet([[0.052, -0.06], [0.052, 0.02]].map(([d, h]) => roofRing(0, 2)([d, h])), (q) => [-q[0], 0, -(q[2] + 0.3) * 1.6]);
}

/** The roof (or, `by` a centimetre in, its lining). */
export function roofPanel(by = 0, steps = 4): Panel {
  const R = TOR_ROOF;
  const edges = DOME.map(roofRing(by, steps));
  const last = edges[edges.length - 1];
  const [hw, ...zs] = [Math.max(...last.map((q) => q[0])), ...last.map((q) => q[2])];
  const [zc, hl] = [(Math.max(...zs) + Math.min(...zs)) / 2, (Math.max(...zs) - Math.min(...zs)) / 2];
  const crown = R.top - R.y - DOME[DOME.length - 1][1];
  const rings = [...edges, ...[0.75, 0.5, 0.25, 0].map((t) => last.map(([x, y, z]): Point => [x * t, y + crown * (1 - ((x * t) / hw) ** 2) * (1 - (((z - zc) * t) / hl) ** 2), zc + (z - zc) * t]))];
  const s = by ? -1 : 1;
  return sheet(rings, (q) => [q[0] * 0.6 * s, s * 0.5, (q[2] + 0.35) * 0.6 * s]);
}
export const SCREEN_PLANE = { at: (x: number, y: number, off = 0): Point => [x, y, screenZ(y) + off], out: unit([0, Math.tan(TOR_SCREEN.rake), 1]) };
