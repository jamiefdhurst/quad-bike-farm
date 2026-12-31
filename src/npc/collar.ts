// The polo's collar, built on the polo's neck edge (see docs/decisions/girls.md, "The polo as a garment"). Pure, on plain data
// (garmentMesh.ts).
//
// A polo collar is a band standing up round the neck (the stand) that folds over at the top and lies back down over itself and
// on to the shirt (the fall), coming down into a point either side at the front. Earlier collars were fitted to her body, which
// has no neckline to sit on; this one stands on the shirt's own cut edge, a smooth ring of points that move with her, and its
// fall is laid on whatever is outermost there (the shirt, or the jumper over it) by rays, so it never sinks in.

import { rayCaster, inTriangle, between, blendWeights, applySkin, unskin, vec } from './garmentMesh.ts';
import type { V3, GarmentVert, GarmentMesh, RayHit } from './garmentMesh.ts';

const { sub, add, scale, cross, norm, lerp, dot } = vec;
const TAU = Math.PI * 2;
const smooth01 = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** A point of the fall and what it was laid on, to lay it again after smoothing. */
type CollarVert = GarmentVert & { lay?: { centre: V3, D: V3, floor: number, press: number } };

/** An open neck: the top of its V, and its half width and middle at a height. */
interface Vee { top: number, halfWidth(y: number): number, mid(y: number): number }

/** What the collar returns: see buildCollar. */
export interface CollarMesh { verts: GarmentVert[], tris: number[][], shade: number[], uv: number[] }

export const COLLAR = {
  stand: 0.03, // height of the stand at the back (m), so the collar stands up her neck there rather than lying on her shoulders
  standFront: 0.012, // and at the front, low where the ends meet
  lean: 0.006, // the stand leans in towards her neck by this at the top, so it closes round it
  roll: 0.009, // how far the fold rolls out over the top of the stand
  out: 0.024, // how far the fall reaches out from the fold, at the back
  drop: 0.007, // how far below the neckline the fall's edge lies, beyond covering the stand
  pointOut: 0.008, // the points: this much further out at the ends (short, so the collar isn't heavy at the front)
  pointDrop: 0.013, // and this much further down
  pointSpread: 0.6, // turned this much out towards her shoulders, so each wing's front edge runs down and outward
  pointReach: 0.75, // over this many radians from each end
  tipRound: 0.05, // radians at each end over which the point's corner is rounded, only slightly
  clear: 0.003, // how far the fall lies off what's under it
  feel: 0.004, // and it looks this far either side down the fall for anything higher under it
  deep: 0.02, // and ignores anything further below it than this (seen through an open neck)
  thickness: 0.0016,
  foldThin: 0.3, // thinner where it folds over the top of the stand, or the inside shows through the sharp bend
  closedGap: 0.0005, // done up, the stand closes over the top of the placket, this far either side of her middle
  placketClear: -0.006, // and the wings start this far beyond the placket's edges (in over them, so they nearly meet)
  cornerSlack: 0.002, // open, they start at the V's corners, looked for this far inside its half width (a corner can fall just inside it)
  smoothing: 4, // passes evening out the fall after it's laid on what's under it, so no fold flips over
  edgeBand: 0.45, // a stitched edge, the outer part of the fall's last strip, so its outline reads against the shirt
  edgeShade: 0.72, // that edge, darker
  underShade: 0.72, // its underside
  // Open, the collar's front ends are turned back: the points longer and spread wider, lying back either side of the V rather
  // than standing up beside it.
  openPoints: 1.7, // the points this many times as long
  openSpread: 0.45,
  popRise: 0.038, // popped: how far the fall stands up above the fold, at the back
  popOut: 0.012, // and how far it flares out from her neck
  columns: 72,
  level: false, // its top as high on one side as the other (levelled about her middle), however she holds her shoulders
};

// The wax jacket's corduroy collar: deeper and heavier than a polo's, with blunter points.
export const COAT_COLLAR = {
  ...COLLAR,
  stand: 0.034,
  standFront: 0.026,
  lean: 0.006,
  roll: 0.012,
  out: 0.045,
  drop: 0.014,
  pointOut: 0.026,
  pointDrop: 0.036,
  tipRound: 0.14,
  clear: 0.004,
  feel: 0.006,
  thickness: 0.003,
  placketClear: 0.003,
  edgeBand: 0,
  openPoints: null, // its open neck's collar is its own (above)
  edgeShade: 0.85,
  underShade: 0.6,
};

// A gilet's stand-up collar (#184): a stand round her neck, standing off it so her own collar comes out inside it, its top turned over
// and standing up again (popped) rather than falling, so it reads as one band about 4 cm deep, the same height nearly to the front.
export const GILET_COLLAR = {
  ...COLLAR,
  stand: 0.028,
  standFront: 0.024,
  lean: -0.004, // it stands a little out from her neck, not in towards it
  roll: 0.003,
  popped: true,
  popRise: 0.012,
  popOut: 0.001,
  pointOut: 0,
  pointDrop: 0,
  pointSpread: 0,
  tipRound: 0.03,
  thickness: 0.003,
  openPoints: null,
  edgeBand: 0.5, // a bound top edge
  edgeShade: 0.72,
  underShade: 0.6,
};

/** The stand collar of a zipped waterproof or fleece (the post's, #1553): the gilet's, standing higher round her neck. */
export const ZIP_COLLAR = { ...GILET_COLLAR, stand: 0.032, standFront: 0.026, popRise: 0.008, level: true };

/** The post's polo's: the girls', levelled. */
export const POST_COLLAR = { ...COLLAR, level: true };

// A shirt's collar (the plaid): sharper points than a polo's and a stitched edge, otherwise its size, so it isn't heavy at the front.
export const SHIRT_COLLAR = {
  ...COLLAR,
  out: 0.027,
  pointOut: 0.011,
  pointDrop: 0.019,
  pointSpread: 0.45, // its wings' front edges run down more than out, close either side of the top button
  tipRound: 0.02,
  thickness: 0.0018,
  openPoints: null, // worn open, its collar is as it is done up
  edgeBand: 0.5, // a stitched edge, the outer half of the fall's last strip
  edgeShade: 0.6, // dark enough to read against the check
};

// A buttoned plaid's collar under the polo's: a lower stand, so the polo's collar folds out over it, and a fall and points a little
// longer than the polo's, so a narrow band of it shows round the back below hers and its points just come out past hers.
export const SHIRT_UNDER_COLLAR = {
  ...SHIRT_COLLAR,
  stand: 0.016,
  standFront: 0.001, // hardly any at the front, under the ends of hers, or it stood up through them
  placketClear: -0.003, // and its wings start a little in over its placket, close together under hers
  out: 0.03,
  drop: 0.011,
  pointOut: 0.014,
  pointDrop: 0.025,
  pointSpread: 0.3,
};

// A work shirt's point collar, for a shirt and tie: stiffer than the plaid's, a taller stand round her neck and long points that
// fall down more than out, either side of the knot, lying over the tie.
export const POINT_COLLAR = {
  ...SHIRT_COLLAR,
  stand: 0.024,
  standFront: 0.02,
  lean: 0.002, // stiff: it hardly leans in
  roll: 0.007,
  out: 0.03,
  pointOut: 0.012,
  pointDrop: 0.038, // points about 4 cm long
  pointSpread: 0.12,
  pointReach: 0.75,
  fallGap: 0.005, // its wings start this close to her middle, over the knot's sides, rather than beside the placket
  tipRound: 0.012,
  thickness: 0.0022,
  smoothing: 2, // evened out less, so it keeps a crisp line
  lie: 0.35, // its points pressed down on to the shirt from about a third of the way down the fall
  deep: Infinity, // pressed down on to whatever is under them, however far
  edgeShade: 1, // no darker edge: on a white shirt it read as a line drawn round it
  edgeBand: 0,
  underShade: 0.94,
};

// A rugby shirt's white twill collar (#869): stiffer and squarer than the polo's, its stand a little higher at the back and hardly leaning
// in, a broad fall, and short square points that stay as they are whether its buttons are done or not.
export const RUGBY_COLLAR = {
  ...COLLAR,
  stand: 0.034, // a little higher at the back than the polo's
  standFront: 0.016,
  lean: 0.002, // stiff: it hardly leans in
  roll: 0.008,
  out: 0.03,
  drop: 0.008,
  pointOut: 0.012,
  pointDrop: 0.022,
  pointSpread: 0.4,
  tipRound: 0.01, // square corners
  thickness: 0.0024, // heavy twill
  smoothing: 2, // evened out less, so it keeps a crisp line
  openPoints: null, // its points the same done up or undone
  edgeBand: 0.5, // a stitched edge
  edgeShade: 0.9,
  underShade: 0.9,
};

// The polo's collar under the shirt: lying close on the polo, so the shirt over it doesn't show it through.
export const POLO_UNDER_SHIRT_COLLAR = { ...COLLAR, stand: 0.017, standFront: 0.013, out: 0.022, drop: 0.006, pointDrop: 0.012, clear: 0.0015 };

// The over-polo's collar: a little smaller than her own polo's, so hers shows round its edge.
export const OVER_COLLAR = { ...COLLAR, stand: 0.026, standFront: 0.015, out: 0.02, pointOut: 0.006, pointDrop: 0.011 };

/** A collar's numbers: COLLAR's, with what the others add (popped, a point collar's gap and lie) and an open neck's points as null for none. */
export type CollarParams = Omit<typeof COLLAR, 'openPoints'> & { openPoints: number | null, popped?: boolean, fallGap?: number, lie?: number };

/**
 * Builds the collar. `shirt` is the garment polo's shell (its neck edge is the points tagged 'neck'), `vee` its open neck if
 * any, `placketWidth` how wide the placket is, `over` the meshes it may lie on (the shirt, the jumper). Done up, the stand
 * closes across the top of the placket and the wings start at the placket's edges, leaving it showing; open, both start at the
 * top corners of the V. Returns { verts, tris, shade }, verts carrying bind, rest, weights and skin like the shirt's.
 */
export function buildCollar(
  shirt: GarmentMesh,
  body: { bones: { Neck: V3 } },
  { vee = null, placketWidth, over }: { vee?: Vee | null, placketWidth: number, over: GarmentMesh[] },
  p: CollarParams = COLLAR,
): CollarMesh | null {
  if (vee && p.openPoints) p = { ...p, pointOut: p.pointOut * p.openPoints, pointDrop: p.pointDrop * p.openPoints, pointSpread: p.openSpread };
  const neck = body.bones.Neck;
  const [x0, , z0] = neck;
  const angleOf = (r: V3) => (((Math.atan2(r[0] - x0, r[2] - z0) % TAU) + TAU) % TAU); // 0 at her front, rising towards her left
  let edge = shirt.verts.filter((v) => v.edge === 'neck' && !v.apart);
  // An open neck: only the round part of the neckline, not down the V.
  if (vee) edge = edge.filter((v) => v.rest[1] >= vee.top - 0.003 || v.rest[2] < z0);
  const ring = edge.map((v) => ({ v, a: angleOf(v.rest) })).sort((a, b) => a.a - b.a);
  if (ring.length < 8) return null;
  // The neck edge at an angle, interpolated round the ring.
  const at = (theta: number): GarmentVert => {
    const a = ((theta % TAU) + TAU) % TAU;
    let i = ring.findIndex((q) => q.a > a);
    if (i < 0) i = 0;
    const lo = ring[(i - 1 + ring.length) % ring.length];
    const hi = ring[i];
    const span = (((hi.a - lo.a) % TAU) + TAU) % TAU || TAU;
    const t = ((((a - lo.a) % TAU) + TAU) % TAU) / span;
    return between(lo.v, hi.v, t);
  };
  // The angles either side of her front where the neck edge is `reach` out from `middle`.
  const ends = (reach: number, middle = x0): [number, number] | null => {
    let a0: number | null = null;
    let a1: number | null = null;
    for (let a = 0; a < Math.PI && a0 === null; a += 0.004) if (at(a).rest[0] - middle >= reach) a0 = a;
    for (let a = TAU; a > Math.PI && a1 === null; a -= 0.004) if (at(a).rest[0] - middle <= -reach) a1 = a;
    return a0 === null || a1 === null ? null : [a0, a1];
  };
  // Open, the wings start at the V's top corners, either side of the V's own middle (it follows her chest's, not her neck's), a
  // little inside its half width, where the cut puts them. Measured from her neck's middle, one corner fell just short, and that wing
  // started a quarter of the way round her neck and lay along her shoulder, its edge a thin line off the collar; with more buttons
  // undone neither was found and she had no collar at all (#1601).
  const standSpan = vee ? ends(vee.halfWidth(vee.top) - p.cornerSlack, vee.mid(vee.top)) : ends(p.closedGap);
  const fallSpan = vee ? standSpan : ends(p.fallGap ?? placketWidth / 2 + p.placketClear);
  if (!standSpan || !fallSpan) return null;

  // What the fall can lie on, near her neck.
  const near = (v: GarmentVert) => Math.hypot(v.rest[0] - x0, v.rest[1] - neck[1], v.rest[2] - z0) < 0.22;
  const ground: GarmentMesh = { verts: [], tris: [] };
  for (const m of over) {
    const base = ground.verts.length;
    ground.verts.push(...m.verts);
    for (const t of m.tris) if (t.some((i) => near(m.verts[i]))) ground.tris.push(t.map((i) => i + base));
  }
  // Sorted by which way round her neck they lie, so a ray only tries the ones in its direction (with a collar over several layers
  // of cloth, trying them all took most of the time it takes to dress her).
  const BINS = 32;
  const binOf = (r: V3) => Math.floor((angleOf(r) / TAU) * BINS) % BINS;
  const bins = Array.from({ length: BINS }, (): number[][] => []);
  for (const t of ground.tris) for (const b of new Set(t.map((i) => binOf(ground.verts[i].rest)))) bins[b].push(t);
  const groundNear = (q: V3): GarmentMesh => {
    const b = binOf(q);
    return { verts: ground.verts, tris: [-1, 0, 1].flatMap((d) => bins[(b + d + BINS) % BINS]) };
  };
  // Each bin's rays made ready once, as many rays go into each (#2022): the same hits as rayHit on groundNear's mesh.
  const casters = new Map<number, (origin: V3, dir: V3) => RayHit | null>();
  const castNear = (q: V3) => {
    const b = binOf(q);
    const known = casters.get(b);
    if (known) return known;
    const made = rayCaster(groundNear(q));
    casters.set(b, made);
    return made;
  };

  const U = [0, 1, 0];
  const outward = (theta: number) => [Math.sin(theta), 0, Math.cos(theta)];
  // The stand is lower towards her front.
  const fromFront = (theta: number) => Math.min(theta, TAU - theta);
  // Levelled (`level`): she stands on one leg, her left shoulder nearly 5 cm the higher, so the neckline is cut higher on that side of her neck, and a stand
  // the same height all round carried its left point up with it. Each side's stand makes up half of what its neckline is out from the other's.
  const levelled = (theta: number) => (p.level ? (at(fallSpan[0] + fallSpan[1] - theta).rest[1] - at(theta).rest[1]) / 2 : 0);
  const standHeight = (theta: number) => p.stand + (p.standFront - p.stand) * smooth01(1 - fromFront(theta) / (fallSpan[0] + p.pointReach)) + levelled(theta);
  const standTop = (theta: number, B: GarmentVert): V3 => add(add(B.rest, scale(U, standHeight(theta))), scale(outward(theta), -p.lean));
  const columns = <T>([a0, a1]: [number, number], n: number, make: (theta: number, c: number) => T): T[] =>
    Array.from({ length: n + 1 }, (_, c) => make(a0 + ((a1 - a0) * c) / n, c));

  // The stand: up from the neck edge all the way round, closing across the top of the placket when done up.
  const stand = columns(standSpan, p.columns, (theta) => {
    const B = at(theta);
    const O = outward(theta);
    const h = standHeight(theta);
    return [add(add(B.rest, scale(U, -0.003)), scale(O, 0.0005)), add(add(B.rest, scale(U, h * 0.5)), scale(O, -p.lean * 0.5)), standTop(theta, B)].map(
      (rest) => ({ ...B, rest }),
    );
  });

  // The fall: over the fold at the top of the stand and down on to what's under it, coming to a point at each end, turned out
  // towards her shoulders there.
  // Close together, so the fall rides over a narrow ridge under it (a jumper's neck) rather than letting it through between.
  const rowsT = [0.06, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
  const [f0, f1] = fallSpan;
  const fall = columns(fallSpan, p.columns, (theta): CollarVert[] => {
    const B = at(theta);
    const O = outward(theta);
    const fromEnd = Math.min(theta - f0, f1 - theta);
    const k = smooth01(1 - fromEnd / p.pointReach); // 1 at the ends, where the points are
    const side = theta < Math.PI ? 1 : -1; // her left wing (+x as she stands) or her right
    const h = standHeight(theta);
    const T = standTop(theta, B);
    const dir = norm(add(O, [side * p.pointSpread * k, 0, 0]));
    const fold = add(add(T, scale(O, p.roll)), scale(U, 0.003));
    // Popped, the fall is turned up: it stands up round her neck from the fold, flaring out, higher towards the points.
    const far = p.popped
      ? add(add(T, scale(dir, p.popOut + p.pointOut * k * 0.7)), scale(U, p.popRise + p.pointDrop * k * 0.25))
      : add(add(T, scale(dir, p.out + p.pointOut * k)), scale(U, -(h + p.drop + p.pointDrop * k)));
    const bez = (t: number): V3 => add(add(scale(T, (1 - t) * (1 - t)), scale(fold, 2 * t * (1 - t))), scale(far, t * t));
    // Lifted on to what's under it, along a line from a point inside her chest below the neck.
    const centre = [x0, B.rest[1] - 0.06, z0];
    const column: CollarVert[] = [{ ...B, rest: T }];
    rowsT.forEach((t, r) => {
      let q = bez(t);
      if (r === rowsT.length - 1 && fromEnd < p.tipRound) q = lerp(q, bez(0.85), 0.25 * (1 - fromEnd / p.tipRound) ** 2);
      if (p.popped) {
        column.push({ ...B, rest: q }); // stood up, it lies on nothing
        return;
      }
      const D = norm(sub(q, centre));
      const mine0 = dot(sub(q, centre), D);
      // What's under it here, and a few millimetres either side down the fall: it rests on the highest of them, so a narrow
      // ridge between two of its points (a jumper's neck) can't come through.
      const down = norm(sub(bez(Math.min(1, t + 0.05)), bez(Math.max(0, t - 0.05))));
      let under: GarmentVert | null = null;
      let surface = -Infinity;
      for (const d of [0, -p.feel, p.feel]) {
        const from = add(q, scale(down, d));
        const hit = castNear(from)(add(from, scale(D, 0.12)), scale(D, -1));
        if (!hit) continue;
        const [b0, b1, b2] = hit.bary; // inTriangle takes its three weights apart as these
        const v = inTriangle(ground, hit.tri, [b0, b1, b2]); // groundNear's points are ground's
        const level = dot(sub(v.rest, centre), D);
        // Over an open neck's V a ray can pass through the gap and find cloth deep inside her; lying on that, or skinned like
        // it, twisted the end of the wing.
        if (vee && level < mine0 - p.deep) continue;
        if (level > surface) surface = level;
        if (!under || d === 0) under = v;
      }
      const floor = surface + p.clear;
      const mine = dot(sub(q, centre), D);
      // A stiff collar's points are pressed down on to what's under them rather than left standing off it (`lie`: from this far
      // down the fall, eased in).
      const press = p.lie != null && surface > -Infinity ? smooth01((t - p.lie) / 0.3) : 0;
      if (mine < floor || press) q = add(q, scale(D, (floor - mine) * (mine < floor ? 1 : press)));
      // Its skin blends from the neck edge's to that of what it lies on, so it moves with her shoulders.
      const s = under ? smooth01(t) : 0;
      column.push({ ...B, rest: q, weights: under ? blendWeights(B.weights, under.weights, s) : B.weights, skin: under ? lerp(B.skin, under.skin, s) : B.skin, lay: { centre, D, floor, press } });
    });
    return column;
  });

  // Even the fall out (each point towards the middle of its neighbours, along and across), then lift anything that went under
  // what it lies on back out: laid point by point, neighbours lifted by different amounts could fold a triangle over.
  for (let pass = 0; pass < p.smoothing; pass++) {
    const next = fall.map((col) => col.map((v) => v.rest));
    for (let c = 1; c < fall.length - 1; c++) {
      for (let r = 2; r < fall[c].length - 1; r++) {
        const n = [fall[c - 1][r], fall[c + 1][r], fall[c][r - 1], fall[c][r + 1]].map((v) => v.rest);
        next[c][r] = lerp(fall[c][r].rest, scale(n.reduce((a, b) => add(a, b)), 0.25), 0.5);
      }
    }
    fall.forEach((col, c) =>
      col.forEach((v, r) => {
        let q = next[c][r];
        if (v.lay) {
          const mine = dot(sub(q, v.lay.centre), v.lay.D);
          if (mine < v.lay.floor || v.lay.press) q = add(q, scale(v.lay.D, (v.lay.floor - mine) * (mine < v.lay.floor ? 1 : v.lay.press)));
        }
        v.rest = q;
      }),
    );
  }

  // A stitched edge (`edgeBand`): the last strip of the fall split twice, so the outer part of it is shaded as a line with a crisp
  // inner edge rather than fading in across the whole strip.
  let edgeRows = 1;
  if (p.edgeBand) {
    const at = (a: GarmentVert, b: GarmentVert, f: number): GarmentVert => ({ ...a, rest: lerp(a.rest, b.rest, f), weights: blendWeights(a.weights, b.weights, f), skin: lerp(a.skin, b.skin, f) });
    for (const col of fall) {
      const [a, b] = col.slice(-2);
      col.splice(col.length - 1, 0, at(a, b, 1 - p.edgeBand - 0.1), at(a, b, 1 - p.edgeBand));
    }
    edgeRows = 2;
  }

  const out: CollarMesh = { verts: [], tris: [], shade: [], uv: [] };
  slab(out, stand, standSpan, p, () => 1, () => 1);
  slab(out, fall, fallSpan, p, (r: number, R: number) => (r >= R - edgeRows ? p.edgeShade : 1), (r: number) => (r <= 2 ? p.foldThin : 1));
  for (const v of out.verts) v.rest = applySkin(v.skin, v.bind);
  return out;
}

/**
 * A grid of points ([column][row]) made into a slab: the outside, an inside the thickness in (times `thin(row)`), and its four
 * edges closed. `shadeOf(row, rows)` shades the outside; the inside is darker.
 */
function slab(
  out: CollarMesh,
  grid: GarmentVert[][],
  [a0, a1]: [number, number],
  p: Pick<CollarParams, 'thickness' | 'underShade'>,
  shadeOf: (row: number, rows: number) => number,
  thin: (row: number) => number,
) {
  const U = [0, 1, 0];
  const C = grid.length;
  const R = grid[0].length;
  const normal = (c: number, r: number) => {
    const dc = sub(grid[Math.min(C - 1, c + 1)][r].rest, grid[Math.max(0, c - 1)][r].rest);
    const dr = sub(grid[c][Math.min(R - 1, r + 1)].rest, grid[c][Math.max(0, r - 1)].rest);
    let n = norm(cross(dc, dr));
    const theta = a0 + ((a1 - a0) * c) / (C - 1);
    if (dot(n, add([Math.sin(theta), 0, Math.cos(theta)], scale(U, 0.3))) < 0) n = scale(n, -1);
    return n;
  };
  // Where each point is on the cloth (m): along each row round her neck, and down each column from the top, so a check drawn from
  // it runs along the collar as it does on a real one, cut on its own, rather than carrying on from the shirt's.
  const along = grid.map(() => Array(R).fill(0));
  const down = grid.map(() => Array(R).fill(0));
  for (let c = 0; c < C; c++) {
    for (let r = 0; r < R; r++) {
      if (c > 0) along[c][r] = along[c - 1][r] + Math.hypot(...sub(grid[c][r].rest, grid[c - 1][r].rest));
      if (r > 0) down[c][r] = down[c][r - 1] + Math.hypot(...sub(grid[c][r].rest, grid[c][r - 1].rest));
    }
  }
  const put = (v: GarmentVert, rest: V3, k: number, c: number, r: number) => {
    out.verts.push({ bind: unskin(v.skin, rest), rest, weights: v.weights, skin: v.skin, normal: [0, 1, 0] });
    out.shade.push(k);
    out.uv.push(along[c][r] - along[C - 1][r] / 2, down[c][r]);
    return out.verts.length - 1;
  };
  const top = grid.map((col, c) => col.map((v, r) => put(v, v.rest, shadeOf(r, R), c, r)));
  const under = grid.map((col, c) => col.map((v, r) => put(v, sub(v.rest, scale(normal(c, r), p.thickness * thin(r))), p.underShade, c, r)));
  const quad = (a: number, b: number, c: number, d: number) => out.tris.push([a, b, c], [b, d, c]);
  for (let c = 0; c < C - 1; c++) {
    for (let r = 0; r < R - 1; r++) {
      quad(top[c][r], top[c + 1][r], top[c][r + 1], top[c + 1][r + 1]);
      quad(under[c + 1][r], under[c][r], under[c + 1][r + 1], under[c][r + 1]);
    }
    quad(top[c][R - 1], top[c + 1][R - 1], under[c][R - 1], under[c + 1][R - 1]);
    quad(under[c][0], under[c + 1][0], top[c][0], top[c + 1][0]);
  }
  for (let r = 0; r < R - 1; r++) {
    quad(under[0][r], under[0][r + 1], top[0][r], top[0][r + 1]);
    quad(top[C - 1][r], top[C - 1][r + 1], under[C - 1][r], under[C - 1][r + 1]);
  }
}
