// Laying a worn seat belt over whoever is sat in the seat (#305). A belt built for the seat alone (belts.js `beltRun`) ran through the
// girls: they sit higher and further forward than its guess, the two are different shapes, and a plaid shirt or a wax jacket stands
// further off them than a polo. So when a girl buckles up, the webbing is laid over her as she is: each point of a guide path, set from
// her hips, is dropped onto her from outside along its own direction, onto the first of her skin or clothes it meets there (the
// outermost), its middle and both edges; then the run is pulled taut between its ends on the car, giving a little into a hollow as
// webbing pressed into clothes does.
//
import { cablePath } from '../../world/kits/cables.ts';
import type { Kit } from '../../world/kits/catalogue.ts';

// Pure (bar the curve the webbing is drawn along, cables.js): what she is made of comes in as triangles ({ positions, tris }: flat [x, y, z, ...] points in the vehicle's frame and three
// indices to a triangle, wound to face out of her), a set for the sash and one for the lap belt; npc/beltSurface.ts gathers them.

type V3 = readonly number[];

/** A point of a guide path: where it is and the way out of her there. */
export interface GuidePoint { at: V3; dir: V3 }

/** What she is made of under one run: flat [x, y, z, ...] points and three indices to a triangle. */
export interface BeltShape { positions: ArrayLike<number>; tris: ArrayLike<number> }

/** A shape's triangles sorted into a grid (see `soup`). */
export interface Soup {
  positions: ArrayLike<number>;
  tris: ArrayLike<number>;
  n: number;
  cells: Map<number, number[]>;
  cell: number;
  lo: number[];
  key: (x: number, y: number, z: number) => number;
  seen: Uint32Array;
  stamp: number;
}

/** A run laid over her: its points and the way the webbing faces at each. */
export interface LaidRun { points: V3[]; faces: V3[] }

export type BeltFit = typeof BELT_FIT;

/**
 * The guide paths, in the sitter's frame from her hips: x towards the belt's outer side (the pillar it comes from), y up, z forward, in
 * metres, each with the way out of her there that it is dropped onto her along. The sash comes over the outer shoulder from behind it,
 * down over the collarbone, between the breasts and across her belly to the far hip by the buckle; the lap belt runs over her hips and
 * across the crease above her thighs.
 */
export const SASH_GUIDE: GuidePoint[] = [
  { at: [0.12, 0.46, -0.08], dir: [0.3, 0.8, -0.6] }, // behind the shoulder, coming over it from the D-loop
  { at: [0.11, 0.49, -0.02], dir: [0.35, 1, 0] }, // on top of the shoulder, halfway from her neck to its point, flat on its slope
  { at: [0.09, 0.42, 0.07], dir: [0.1, 0.6, 1] }, // over the collarbone
  { at: [0.04, 0.33, 0.13], dir: [0, 0.2, 1] },
  { at: [0, 0.25, 0.15], dir: [0, 0, 1] }, // the breastbone, between the breasts
  { at: [-0.05, 0.16, 0.14], dir: [0, 0, 1] },
  { at: [-0.1, 0.08, 0.12], dir: [-0.2, 0.2, 1] },
  { at: [-0.14, 0.03, 0.08], dir: [-0.4, 0.6, 0.7] }, // the far hip
  { at: [-0.19, 0, 0.01], dir: [-1, 0.4, 0.2] }, // round its side to the buckle
];
export const LAP_GUIDE: GuidePoint[] = [
  { at: [0.19, 0.02, 0], dir: [1, 0.4, 0.2] }, // round the outer hip from the reel
  { at: [0.15, 0.05, 0.07], dir: [0.5, 0.6, 0.7] },
  { at: [0.07, 0.07, 0.11], dir: [0, 0.6, 0.8] }, // across the crease between her thighs and her belly
  { at: [0, 0.07, 0.12], dir: [0, 0.6, 0.8] },
  { at: [-0.07, 0.07, 0.11], dir: [0, 0.6, 0.8] },
  { at: [-0.13, 0.05, 0.07], dir: [-0.5, 0.6, 0.7] },
  { at: [-0.18, 0.01, 0.01], dir: [-1, 0.4, 0.2] }, // round the inner hip to the buckle
];

export const BELT_FIT = {
  clear: 0.008, // metres the webbing's middle lies off the outermost layer under it (it is 3 mm thick)
  width: 0.046, // the webbing's width: both its edges are laid on her, not only its middle
  from: 0.2, // metres out from a guide point that it is dropped onto her from
  reach: 0.35, // and how far it may drop: past that, nothing of hers is there and the guide point stays
  between: 3, // points added between each two of a guide, so the webbing can't cut a corner of her between them
  taut: 6, // passes pulling it taut
  neck: [0, 0.424, 0.048], // her neck from her hips as the guides were drawn (sat, the clip's first frame): where hers is now moves the sash's guide
  give: 0.9, // how much of the way into a hollow it bridges the webbing gives (pressed into her clothes, not a steel bar)
  steps: 4, // points of the drawn curve between each two laid points (belts.js wornBeltGeometry draws it with as many)
  checks: 8, // goes at lifting the laid points where the drawn curve between them dips into her
  cell: 0.03, // metres a side of the grid her triangles are sorted into, so a ray only tries those near it
  dip: 0.04, // metres deep a dip can be: her surface further over the curve than this is some other part of her
};

const sub = (a: V3, b: V3) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, k: number) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3) => scale(a, 1 / (Math.hypot(...a) || 1));

/** A guide with `n` points added between each two, their places and directions evenly between theirs. */
export function denser(guide: readonly GuidePoint[], n: number): GuidePoint[] {
  const out: GuidePoint[] = [];
  for (let i = 0; i < guide.length; i++) {
    out.push(guide[i]);
    if (i === guide.length - 1) break;
    for (let k = 1; k <= n; k++) {
      const mix = (a: V3, b: V3) => a.map((v, j) => v + (b[j] - v) * (k / (n + 1)));
      out.push({ at: mix(guide[i].at, guide[i + 1].at), dir: mix(guide[i].dir, guide[i + 1].dir) });
    }
  }
  return out;
}

/**
 * Runs a lay's steps (the `*Steps` generators below) to the end at once and gives what it returns. A lay in play is run a few
 * milliseconds a frame instead (npc/beltSurface.ts layBelt, #1818): the steps yield every so often so it can stop between any two.
 */
export function drain<T>(steps: Generator<unknown, T, unknown>): T {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** Triangles sorted into a grid at a time, between yields. */
export const SOUP_SLICE = 1500;

/**
 * A set of triangles sorted into a grid of `cell` metres for `firstHit`: each is listed in every cell its bounds touch, so a ray finds
 * every triangle it can meet in the cells it passes through.
 */
export function soup(shape: BeltShape, cell = BELT_FIT.cell): Soup {
  return drain(soupSteps(shape, cell));
}

/** soup, yielding every SOUP_SLICE triangles. */
export function* soupSteps({ positions, tris }: BeltShape, cell = BELT_FIT.cell): Generator<void, Soup, unknown> {
  const n = tris.length / 3;
  const lo = [Infinity, Infinity, Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], positions[i + k]);
  const cells = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => (x * 1024 + y) * 1024 + z;
  for (let t = 0; t < n; t++) {
    if (t % SOUP_SLICE === SOUP_SLICE - 1) yield;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let c = 0; c < 3; c++) {
      for (let k = 0; k < 3; k++) {
        const v = Math.floor((positions[tris[t * 3 + c] * 3 + k] - lo[k]) / cell);
        min[k] = Math.min(min[k], v);
        max[k] = Math.max(max[k], v);
      }
    }
    for (let x = min[0]; x <= max[0]; x++) {
      for (let y = min[1]; y <= max[1]; y++) {
        for (let z = min[2]; z <= max[2]; z++) {
          const k = key(x, y, z);
          let list = cells.get(k);
          if (!list) {
            list = [];
            cells.set(k, list);
          }
          list.push(t);
        }
      }
    }
  }
  return { positions, tris, n, cells, cell, lo, key, seen: new Uint32Array(n), stamp: 0 };
}

/**
 * How far along the ray from `o` along unit `d` it first meets the outside of a triangle of `s` (one facing back along the ray), within
 * `far`; null if it meets none. From inside a part of her (a ray starting in her bust), its inside is passed through.
 */
export function firstHit(s: Soup, o: V3, d: V3, far: number): number | null {
  const { positions: P, tris, cells, cell, lo, key, seen } = s;
  const stamp = ++s.stamp;
  let best: number | null = null;
  // The cells along the ray, a quarter of a cell at a time so none it crosses is missed.
  const steps = Math.ceil(far / (cell / 4));
  let last: number | null = null;
  for (let i = 0; i <= steps; i++) {
    const f = (far * i) / steps;
    const c = [0, 1, 2].map((a) => Math.floor((o[a] + d[a] * f - lo[a]) / cell));
    const k = key(c[0], c[1], c[2]);
    if (k === last) continue;
    last = k;
    const list = cells.get(k);
    if (!list) continue;
    for (const t of list) {
      if (seen[t] === stamp) continue;
      seen[t] = stamp;
      const i0 = tris[t * 3] * 3;
      const i1 = tris[t * 3 + 1] * 3;
      const i2 = tris[t * 3 + 2] * 3;
      // Moller-Trumbore.
      const e1 = [P[i1] - P[i0], P[i1 + 1] - P[i0 + 1], P[i1 + 2] - P[i0 + 2]];
      const e2 = [P[i2] - P[i0], P[i2 + 1] - P[i0 + 1], P[i2 + 2] - P[i0 + 2]];
      const p = cross(d, e2);
      const det = dot(e1, p);
      if (det < 1e-12) continue; // edge on, or its inside: the triangle faces the way the ray goes
      const inv = 1 / det;
      const tv = [o[0] - P[i0], o[1] - P[i0 + 1], o[2] - P[i0 + 2]];
      const u = dot(tv, p) * inv;
      if (u < 0 || u > 1) continue;
      const q = cross(tv, e1);
      const v = dot(d, q) * inv;
      if (v < 0 || u + v > 1) continue;
      const dist = dot(e2, q) * inv;
      if (dist > 0 && dist <= far && (best === null || dist < best)) best = dist;
    }
    if (best !== null && best < f - cell) break; // nothing in a cell further on can be nearer
  }
  return best;
}

/** Where along the line from `at` along `dir` the segment from `a` to `b` passes closest to it, as a distance along `dir`. */
export function acrossLine(at: V3, dir: V3, a: V3, b: V3): number {
  const u = sub(b, a);
  const w = sub(at, a);
  const du = dot(dir, u);
  const den = dot(u, u) - du * du; // dir is of unit length
  const k = Math.min(1, Math.max(0, den > 1e-9 ? (dot(u, w) - du * dot(dir, w)) / den : 0)); // how far from a to b
  return dot(sub(add(a, scale(u, k)), at), dir);
}

/**
 * One guide path laid over her, in the vehicle's frame: each point dropped onto her along its direction (its middle and both edges, the
 * highest of the three), `clear` of her, then pulled taut between `from` and `to` (the belt's ends on the car), giving `give` of the
 * way back into a hollow it bridges. `hips`: her hips in the vehicle's frame; `out`: +1 when the belt's outer side is the vehicle's +x,
 * -1 when it is -x. Returns { points, faces }: the faces are the directions, the way the webbing faces at each point.
 */
export function fitPath(guide: readonly GuidePoint[], hips: V3, out: number, s: Soup, p: BeltFit = BELT_FIT, from: V3 | null = null, to: V3 | null = null, neck: V3 | null = null): LaidRun {
  return drain(fitPathSteps(guide, hips, out, s, p, from, to, neck));
}

/** fitPath, yielding after each point is dropped onto her and each point of the drawn curve is checked. */
export function* fitPathSteps(
  guide: readonly GuidePoint[],
  hips: V3,
  out: number,
  s: Soup,
  p: BeltFit = BELT_FIT,
  from: V3 | null = null,
  to: V3 | null = null,
  neck: V3 | null = null,
): Generator<void, LaidRun, unknown> {
  // Moved with her neck as far as it is above her hips: she leans and her shoulders come forward as she sits on, and the guide with them.
  const lean = neck ? [neck[0] - hips[0] - out * p.neck[0], neck[1] - hips[1] - p.neck[1], neck[2] - hips[2] - p.neck[2]] : [0, 0, 0];
  const place = ([x, y, z]: V3) => {
    const k = Math.min(1, Math.max(0, y / p.neck[1]));
    return [hips[0] + out * x + lean[0] * k, hips[1] + y + lean[1] * k, hips[2] + z + lean[2] * k];
  };
  const abs = denser(guide, p.between).map((g) => ({ at: place(g.at), dir: unit([out * g.dir[0], g.dir[1], g.dir[2]]) }));
  const lift: number[] = [];
  for (let i = 0; i < abs.length; i++) {
    const { at, dir } = abs[i];
    yield;
    const along = unit(sub(abs[Math.min(i + 1, abs.length - 1)].at, abs[Math.max(i - 1, 0)].at));
    const across = unit(cross(along, dir));
    let best: number | null = null; // how far out from the guide point the webbing lies on her, the most of its three lines
    for (const e of [-p.width / 2, 0, p.width / 2]) {
      const start = add(add(at, scale(across, e)), scale(dir, p.from));
      const hit = firstHit(s, start, scale(dir, -1), p.reach);
      if (hit !== null && (best === null || p.from - hit > best)) best = p.from - hit;
    }
    lift.push(best === null ? 0 : best + p.clear);
  }
  const own = [...lift];
  const at = (i: number) => add(abs[i].at, scale(abs[i].dir, lift[i]));
  for (let pass = 0; pass < p.taut; pass++) {
    for (let i = 0; i < abs.length; i++) {
      const a = i ? at(i - 1) : from;
      const b = i < abs.length - 1 ? at(i + 1) : to;
      if (!a || !b) continue;
      lift[i] = Math.max(lift[i], acrossLine(abs[i].at, abs[i].dir, a, b));
    }
  }
  for (let i = 0; i < lift.length; i++) lift[i] -= (lift[i] - own[i]) * p.give; // never below where it lies on her
  // The curve drawn through them can dip between two laid points where she curves sharply (a bare shoulder, the step up onto a tie):
  // check it as drawn, its middle and both edges, and lift the laid points either side of wherever it is in.
  for (let round = 0; round < p.checks; round++) {
    const anchors = [from ?? at(0), ...abs.map((_, i) => at(i)), to ?? at(abs.length - 1)];
    const faces = [abs[0].dir, ...abs.map((a) => a.dir), abs[abs.length - 1].dir];
    const path = cablePath(anchors, { sag: 0, steps: p.steps });
    const turned = cablePath(faces, { sag: 0, steps: p.steps });
    const need = abs.map(() => 0);
    for (let j = p.steps; j < path.length - p.steps; j++) { // not the spans to the car's ends: they come off the D-loop, reel and buckle
      if (j % 4 === 0) yield;
      const face = unit(turned[j]);
      const along = unit(sub(path[j + 1], path[j - 1]));
      const across = unit(cross(along, face));
      let deficit = 0;
      for (const e of [-p.width / 2, 0, p.width / 2]) {
        const start = add(add(path[j], scale(across, e)), scale(face, p.from));
        const hit = firstHit(s, start, scale(face, -1), p.reach);
        // Only her surface close over it: a dip between two laid points is shallow, and further out is another part of her (her bust over the lap).
        if (hit !== null && p.from - hit < p.dip) deficit = Math.max(deficit, p.from - hit + p.clear / 2);
      }
      if (deficit <= 0) continue;
      const span = j / p.steps - 1; // in laid points: between `i` and `i + 1`
      for (const [i, w] of [[Math.floor(span), 1 - (span % 1)], [Math.floor(span) + 1, span % 1]]) {
        if (i >= 0 && i < need.length && w > 0.2) need[i] = Math.max(need[i], deficit * 1.2);
      }
    }
    if (!need.some((n) => n > 0)) break;
    for (let i = 0; i < lift.length; i++) lift[i] += need[i];
  }
  return { points: abs.map((_, i) => at(i)), faces: abs.map((a) => a.dir) };
}

/**
 * Both runs of a worn belt laid over her (`shape`: { sash, lap }, the triangles of hers each lies on, { positions, tris }), as anchors in the vehicle's frame,
 * each with the way it faces at each: `diagonal` from the D-loop `top` over her to the `buckle`, and `lap` from the reel `low` across her
 * to it. `lapOnly` gives no diagonal.
 */
export function fitWornBelt(belt: WornBeltEnds, hips: V3, out: number, shape: { sash: BeltShape; lap: BeltShape }, p: BeltFit = BELT_FIT, neck: V3 | null = null): WornBeltFit {
  return drain(fitWornBeltSteps(belt, hips, out, shape, p, neck));
}

/** Where a worn belt is fixed to the car: the D-loop, the reel and the buckle, and whether it has a diagonal at all. */
export interface WornBeltEnds { top: V3; low: V3; buckle: V3; lapOnly?: boolean }

/** Both runs of a worn belt laid over her. */
export interface WornBeltFit { diagonal: LaidRun | null; lap: LaidRun }

/** fitWornBelt, yielding between its steps (fitPathSteps, soupSteps) so it can be laid a little at a time. */
export function* fitWornBeltSteps(
  { top, low, buckle, lapOnly = false }: WornBeltEnds,
  hips: V3,
  out: number,
  shape: { sash: BeltShape; lap: BeltShape },
  p: BeltFit = BELT_FIT,
  neck: V3 | null = null,
): Generator<void, WornBeltFit, unknown> {
  const ends = (f: LaidRun, from: V3): LaidRun => ({ points: [from, ...f.points, buckle], faces: [f.faces[0], ...f.faces, f.faces[f.faces.length - 1]] });
  const lapSoup = yield* soupSteps(shape.lap, p.cell);
  const lap = ends(yield* fitPathSteps(LAP_GUIDE, hips, out, lapSoup, p, low, buckle), low);
  if (lapOnly) return { diagonal: null, lap };
  const sashSoup = yield* soupSteps(shape.sash, p.cell);
  return { diagonal: ends(yield* fitPathSteps(SASH_GUIDE, hips, out, sashSoup, p, top, buckle, neck), top), lap };
}

/** What the belt-fitting code holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Belt fit',
  about: 'Lays a seat belt over whoever sits in it: guides, a triangle soup of the body and the path laid across it',
  helpers: {
    denser: 'fitting a belt over a girl: numbers and paths, no model',
    drain: 'fitting a belt over a girl: numbers and paths, no model',
    soup: 'fitting a belt over a girl: numbers and paths, no model',
    soupSteps: 'fitting a belt over a girl: numbers and paths, no model',
    firstHit: 'fitting a belt over a girl: numbers and paths, no model',
    acrossLine: 'fitting a belt over a girl: numbers and paths, no model',
    fitPath: 'fitting a belt over a girl: numbers and paths, no model',
    fitPathSteps: 'fitting a belt over a girl: numbers and paths, no model',
    fitWornBelt: 'fitting a belt over a girl: numbers and paths, no model',
    fitWornBeltSteps: 'fitting a belt over a girl: numbers and paths, no model',
  },
  pieces: [],
  noPieces: 'Pure fitting maths for laying belt webbing over a body: guides, spatial hashing and ray tests, nothing a place builds or sees.',
};
