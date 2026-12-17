// A jumper tied round her waist by its sleeves (#186): the two sleeves wrapped round her hips from the back as a thick, rucked band,
// knotted at the front with their cuffs hanging down from the knot, and the body of the jumper hanging behind her over her seat as a
// short apron of knit, gathered into soft folds, its ribbed hem at the bottom. Pure: the shape is worked out as she stands (posed,
// in her root's frame) from `surface(y, dir)`, the distance out from her middle to her body, then carried back to her bind pose and
// skinned by `nearest(p)` (the weights and skin of her body nearest each point), so it moves with her hips and thighs as she sits.

import { unskin } from './garmentMesh.ts';

export const TIED = {
  bandDrop: -0.012, // m below her waist (the shorts' top) that the middle of the band of sleeves sits: a little above it, at her own waist,
  // clear of her wrists as her hands hang beside her hips (lower, it went through them)
  bandHalf: 0.03, // half its height
  bandOut: 0.026, // m off her at its edges: over her shorts or the untucked hem of her top
  bandBulge: 0.02, // and further out at its middle: two thicknesses of sleeve, rolled
  rucks: 11, // the twisted sleeves' rucks round her
  panelLength: 0.4, // m from the band to the hem of the body hanging behind her
  panelHalfAngle: 1.15, // radians each side of her back that it covers, round towards her hips but behind her hands hanging there
  panelOut: 0.03, // m off her under the band, hanging straight from her seat's fullest
  panelFlare: 0.016, // and out a little more towards its hem
  folds: 0.009, // the depth of its soft folds at the hem, fewer towards the band
  thick: 0.007, // the knit's thickness, seen at its edges
  rib: 0.032, // the ribbed hem's depth
  ribShade: 0.76, // the rib, a shade darker (as the jumper's bands, polo.js JUMPER)
  knot: [0.046, 0.034, 0.028], // the knot's half width, height and depth
  cuffLength: 0.17, // m the sleeves' ends hang down from the knot
  cuffRadius: 0.024, // their half width at the knot
};

/** A point or a direction, [x, y, z]. */
type P3 = number[];

/** A row of a part: each point with its shade. */
type Row = [P3, number][];

/** A part of the jumper: its rows, whether each row closes round, which way it faces (see `part`), and a closed end's shade. */
interface Part { name: string, rows: Row[], closed: boolean, out: 'away' | 'axis' | P3 | null, cap: number | null }

/** Her skin at a posed point: its weights, the skin's bind-to-rest map, and the nearest point's own where a blend is all but flat. */
type Nearest = (p: P3) => { weights: number[][], skin: number[], own?: number[] | null };

/** Her middle and which way she faces: `centre` [x, z], `front` and `left` level unit vectors (root frame). */
export interface TiedFrame { centre: number[], front: P3, left: P3 }

/** One of the two skinned meshes, as arrays (see buildTiedJumper). */
export interface TiedArrays {
  positions: P3[], normals: P3[], weights: number[][][], colors: number[], index: number[], posed: P3[],
  parts: { name: string, start: number, count: number }[],
}

const lerp3 = (a: P3, b: P3, t: number) => a.map((v, i) => v + (b[i] - v) * t);
const add3 = (a: P3, b: P3, k = 1) => a.map((v, i) => v + b[i] * k);
const norm3 = (a: P3) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
const cross3 = (a: P3, b: P3) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smooth01 = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/**
 * The tied jumper as arrays for two skinned meshes, { tied, body }, each { positions (bind, root frame), normals, weights, colors, index, parts }.
 * `frame`: { centre: [x, z] (her middle), front, left (unit vectors, root frame, level) }; `waist`: the shorts' top (y, root frame);
 * `surface(y, dir)`: metres from her middle at height y out to her body along `dir`, or null; `nearest(p)`: { weights, skin } of her
 * body at posed point p; `tint`: [r, g, b] of the knit.
 */
export function buildTiedJumper({ frame, waist, surface, nearest, tint, T = TIED }: {
  frame: TiedFrame, waist: number, surface: (y: number, dir: P3) => number | null | undefined, nearest: Nearest, tint: number[], T?: typeof TIED,
}): { tied: TiedArrays, body: TiedArrays } {
  const { front, left } = frame;
  const up = [0, 1, 0];
  const dirAt = (ang: number) => add3(front.map((v) => v * Math.cos(ang)), left, Math.sin(ang));
  const at = (y: number, ang: number, r: number) => add3([frame.centre[0], y, frame.centre[1]], dirAt(ang), r);
  const yb = waist - T.bandDrop;
  // Her body's distance out, remembered per direction so a miss (between her legs, past her side) takes the last one found.
  const seen = new Map<number, number>();
  const body = (y: number, ang: number) => {
    const key = Math.round(ang * 1000);
    const r = surface(y, dirAt(ang));
    if (r != null && r > 0.03) seen.set(key, r);
    return seen.get(key) ?? r ?? 0.14;
  };

  const parts: Part[] = [];
  // A part: rows of points [p, shade], joined into quads; `closed` joins each row's last point to its first; `out` the side it faces.
  const part = (name: string, rows: Row[], { closed = false, out = null, cap = null }: { closed?: boolean, out?: Part['out'], cap?: number | null } = {}) =>
    parts.push({ name, rows, closed, out, cap });

  // The band of sleeves, round her from the back, rucked where they are twisted together.
  const around = 72;
  const band: Row[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const y = yb + T.bandHalf * (1 - 2 * t);
    const row: Row = [];
    for (let j = 0; j < around; j++) {
      const ang = (j / around) * Math.PI * 2;
      const ruck = Math.sin(ang * T.rucks + t * 2.2);
      // Fullest by the knot where the two sleeves are wound together, thinner round her back where one sleeve's width lies flat.
      const wound = 0.55 + 0.45 * (0.5 + 0.5 * Math.cos(ang));
      const r = body(y, ang) + T.bandOut + T.bandBulge * wound * Math.sin(Math.PI * t) + 0.005 * ruck * Math.sin(Math.PI * t);
      row.push([at(y, ang, r), 0.9 + 0.08 * Math.sin(Math.PI * t) - 0.06 * (0.5 + 0.5 * ruck)]);
    }
    band.push(row);
  }
  part('band', band, { closed: true, out: 'away' });

  // The knot at the front: a lumpy round of knit over the band.
  const kr = body(yb, 0) + T.bandOut + T.bandBulge * 0.7 + T.knot[2] * 0.55;
  const kc = at(yb, 0, kr);
  const knot: Row[] = [];
  for (let i = 0; i <= 10; i++) {
    const th = (i / 10) * Math.PI; // from the top down
    const row: Row = [];
    for (let j = 0; j < 20; j++) {
      const ph = (j / 20) * Math.PI * 2;
      const lump = 1 + 0.12 * Math.sin(3 * th + 0.4) * Math.sin(2 * ph + 1.1) + 0.06 * Math.sin(5 * ph);
      const x = Math.sin(th) * Math.cos(ph) * T.knot[0] * lump;
      const yy = Math.cos(th) * T.knot[1] * lump;
      const z = Math.sin(th) * Math.sin(ph) * T.knot[2] * lump;
      row.push([add3(add3(add3(kc, left, x), up, yy), front, z), 0.86 + 0.06 * Math.sin(2 * ph + th)]);
    }
    knot.push(row);
  }
  part('knot', knot, { closed: true, out: kc });

  // The two cuffs' ends hanging from the knot over her front, splaying a little, flattened against her, ribbed at the end.
  for (const s of [-1, 1]) {
    const rows: Row[] = [];
    let rr = kr - T.knot[2] * 0.5;
    const n = 12;
    // The two ends unlike: one longer and hanging nearly straight, the other shorter and kicked out, each a little twisted.
    const len = T.cuffLength * (s < 0 ? 1.15 : 0.82);
    const splay = s < 0 ? 0.1 : 0.24;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const y = yb - 0.012 - u * len;
      const ang = s * (0.07 + splay * u);
      // Hanging straight down off her belly rather than following it in, as cloth does.
      rr = Math.max(body(y, ang) + 0.012, rr - 0.2 * (len / n));
      const radius = T.cuffRadius * (1 - 0.12 * u);
      const centre = lerp3(add3(add3(kc, left, s * 0.016), up, -0.01), at(y, ang, rr + radius * 0.6), smooth01(u / 0.25));
      const radial = dirAt(ang);
      const across = norm3(cross3(up, radial));
      const rib = smooth01((u - (1 - T.rib / len)) / 0.06);
      const twist = s * 0.5 * u;
      const row: Row = [];
      for (let j = 0; j < 14; j++) {
        const ph = (j / 14) * Math.PI * 2 + twist;
        const w = radius * (1.15 - 0.1 * rib) * Math.cos(ph);
        const d = radius * 0.55 * Math.sin(ph);
        row.push([add3(add3(centre, across, w), radial, d), (0.92 - 0.06 * Math.max(0, -Math.sin(ph))) * (1 - (1 - T.ribShade) * rib)]);
      }
      rows.push(row);
    }
    part(s < 0 ? 'cuffRight' : 'cuffLeft', rows, { closed: true, out: 'axis', cap: 0.35 });
  }

  // The body of the jumper hanging behind her: an outer face and an inner a knit's thickness in, joined round its sides and hem.
  const cols = 44;
  const rowsN = 16;
  const outer: Row[] = [];
  const inner: Row[] = [];
  const reach: number[] = new Array(cols + 1).fill(0);
  for (let i = 0; i <= rowsN; i++) {
    const v = i / rowsN;
    const yRow = yb - 0.012 - v * T.panelLength;
    const rib = smooth01((v - (1 - T.rib / T.panelLength)) / 0.03);
    const o: Row = [];
    const n: Row = [];
    for (let j = 0; j <= cols; j++) {
      const ang = Math.PI - T.panelHalfAngle + (j / cols) * 2 * T.panelHalfAngle;
      // The hem uneven: longer on one side, where it hangs off that hip, and dipping in the folds.
      const y = yRow - v * v * (0.03 * (j / cols) + 0.01 * Math.sin(7 * ang + 1.1));
      reach[j] = Math.max(reach[j], body(y, ang)); // hangs straight down from her seat's fullest, never back in under it
      const fold = Math.sin(7 * ang + 1.1);
      const edge = Math.min(j, cols - j) / cols;
      const tuck = edge < 0.08 ? 0.008 * (1 - edge / 0.08) : 0;
      const top = smooth01(v / 0.08); // tucked under the band at the top
      const r =
        reach[j] + T.bandOut - 0.004 + (T.panelOut - T.bandOut + 0.004) * top + T.panelFlare * v + T.folds * v * fold + 0.004 * v * Math.sin(13 * ang + 0.3) - tuck - 0.004 * rib;
      const shade = (1 - 0.07 * v * Math.max(0, -fold)) * (1 - (1 - T.ribShade) * rib);
      o.push([at(y, ang, r), shade]);
      n.push([at(y, ang, r - T.thick), shade * 0.62]);
    }
    outer.push(o);
    inner.push(n);
  }
  part('panel', outer, { out: 'away' });
  part('panelInside', inner, { out: 'away' }); // facing out as the outer face does: drawn from both sides, and what it covers is behind it
  // Its edges: down each side and along the hem, a strip from the outer face to the inner.
  const strip = (name: string, list: number[][]) => part(name, [list.map(([r, c]) => outer[r][c]), list.map(([r, c]) => inner[r][c])], { out: 'away' });
  strip('panelLeftEdge', Array.from({ length: rowsN + 1 }, (_, i) => [i, cols]));
  strip('panelRightEdge', Array.from({ length: rowsN + 1 }, (_, i) => [i, 0]));
  strip('panelHem', Array.from({ length: cols + 1 }, (_, j) => [rowsN, j]));

  // Two meshes: the band, the knot and the cuffs; and the body hanging behind, which she sits on (hidden while she is sat, outfit.js).
  const behind = (p: Part) => p.name.startsWith('panel');
  return { tied: toArrays(parts.filter((p) => !behind(p)), frame, nearest, tint), body: toArrays(parts.filter(behind), frame, nearest, tint) };
}

/** Every part's rows of posed points into one indexed mesh, carried back to her bind pose with her nearest skin. */
function toArrays(parts: Part[], frame: TiedFrame, nearest: Nearest, tint: number[]): TiedArrays {
  const positions: P3[] = [];
  const posed: P3[] = [];
  const weights: number[][][] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const spans: TiedArrays['parts'] = [];
  const finite = (q: P3) => q.every(Number.isFinite);
  const push = (p: P3, shade: number) => {
    const { weights: w, skin, own } = nearest(p);
    posed.push(p);
    // A blend of skins either side of a bend can be all but flat (no inverse): then the nearest point's own, else the point as posed.
    let q = unskin(skin, p);
    if (!finite(q) && own) q = unskin(own, p);
    if (!finite(q)) q = p.slice();
    positions.push(q);
    weights.push(w);
    colors.push(tint[0] * shade, tint[1] * shade, tint[2] * shade);
    return positions.length - 1;
  };
  for (const { name, rows, closed, out, cap } of parts) {
    const start = positions.length;
    const ids = rows.map((row) => row.map(([p, shade]) => push(p, shade)));
    const tris: number[][] = [];
    const w = rows[0].length;
    for (let r = 0; r < rows.length - 1; r++) {
      for (let j = 0; j < (closed ? w : w - 1); j++) {
        const a = ids[r][j];
        const b = ids[r][(j + 1) % w];
        const c = ids[r + 1][j];
        const d = ids[r + 1][(j + 1) % w];
        tris.push([a, c, b], [b, c, d]);
      }
    }
    if (cap != null) {
      // The cuff's open end closed with a dark inside, so it doesn't look hollow.
      const last = ids[ids.length - 1];
      const mid = last.reduce((s, i) => add3(s, posed[i], 1 / last.length), [0, 0, 0]);
      const ci = push(mid, cap);
      for (let j = 0; j < last.length; j++) tris.push([last[j], ci, last[(j + 1) % last.length]]);
    }
    // Wound to face `out`: away from her middle, towards it, or away from a point (the knot's middle).
    let facing = 0;
    for (const [a, b, c] of tris) {
      const n = cross3(sub3(posed[b], posed[a]), sub3(posed[c], posed[a]));
      const mid = posed[a];
      const from = Array.isArray(out) ? out : [frame.centre[0], mid[1], frame.centre[1]];
      facing += dot3(n, sub3(mid, from));
    }
    const flip = (out === 'axis' ? -facing : facing) < 0;
    for (const t of tris) index.push(...(flip ? [t[0], t[2], t[1]] : t));
    spans.push({ name, start, count: positions.length - start });
  }
  // Normals from the bind-pose triangles, each point's the sum of its faces'.
  const normals = positions.map(() => [0, 0, 0]);
  for (let k = 0; k < index.length; k += 3) {
    const [a, b, c] = [index[k], index[k + 1], index[k + 2]];
    const n = cross3(sub3(positions[b], positions[a]), sub3(positions[c], positions[a]));
    for (const i of [a, b, c]) normals[i] = add3(normals[i], n);
  }
  return { positions, normals: normals.map(norm3), weights, colors, index, posed, parts: spans };
}

const sub3 = (a: P3, b: P3) => a.map((v, i) => v - b[i]);
const dot3 = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
