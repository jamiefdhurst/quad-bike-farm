// Bib and brace dungarees (#870): the garment shorts.js cuts (DUNGAREES: the jeans' legs and seat with a bib up to the middle of her
// chest), with what is laid on it made here, all as one piece so a dungarees day draws what a jeans day does. Two straps laid by rays
// over the top she has on, from the bib's top corners over her shoulders to an X at her back and down to the waistband; or one of them
// let down, hanging from the back of the waistband behind her. A metal clasp on each strap's end, hooked over a metal button at the bib's
// corner, and two metal buttons at each hip's opening, all laid on the cloth (polo.js layOnCloth). A patch pocket on the bib split for a
// pencil, and a rule pocket and a hammer loop on her right leg. Pure, on her body as plain data (garmentMesh.js).
// docs/decisions/girls.md, "#870: Dungarees".

import { buildShorts, DUNGAREES, type BibbedFields, type DungareesCut, type ShortsBody } from './shorts.ts';
import { bustOf } from './crop.ts';
import { layOnCloth, buttonShape, type LayBase, type LaidShape } from './polo.ts';
import { rayHit, inTriangle, unskin, applySkin, applySkinDir, smoothNormals, blendWeights, vec, type GarmentMesh, type GarmentVert, type V3 } from './garmentMesh.ts';

const { add, sub, scale, dot, cross, norm, lerp } = vec;
const smooth01 = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export const DUNGAREE_PARTS = {
  strapWidth: 0.035, // each strap (m)
  strapLift: 0.004, // how far it lies off what is under it: closer, her polo came through it on the slope over Jess's bust, as drawn
  strapCross: 0.0025, // her left one this much further off down her back, so it lies over the other where they cross
  strapShoulder: 0.1, // over her shoulder this far either side of her neck: further out her sleeve's seam lifts with her arm, and under it
  strapBack: 0.07, // its back end this far from her middle at the waistband, on her other side: so the two cross in an X
  stitch: 0.004, // a strap's edges a shade darker, with a line of gold stitching half this far in from each
  edgeShade: 0.8,
  clasp: [0.034, 0.046, 0.0012], // a strap's clasp: width (inside the strap's), height (along the strap) and thickness
  claspHole: [0.018, 0.024], // the slot its button sits in
  claspIn: 0.024, // the bib's buttons this far in from its sides
  claspDown: 0.035, // and down from its top
  buttonRadius: 0.0075, // the bib's buttons, in their clasps' slots
  sideButtonRadius: 0.007, // the two at each hip's opening
  sideButtons: [0.016, 0.058], // their heights below the top of the waistband
  sideButtonForward: 0.011, // on the front's edge, this far forward of the seam (or of the gap, undone)
  hang: 0.44, // a strap let down hangs this far below the waistband
  hangLift: 0.003, // and this far off her seat
  hipsFrom: 0.03, // skinned to her hips where it is sewn on at the waistband, and as the cloth under it from this far down: further, sat on a
  // log or a bunk it went 4 to 7 cm into it
  hangSlope: 0.35, // below her bust the bib falls back this many metres a metre down towards the waistband
  hangMax: 0.03, // and stands no more than this far off where she is under it
  pocket: { width: 0.12, height: 0.11, below: 0.03, pencil: 0.032, lift: 0.0013 }, // on the bib, its top this far below the bib's
  rulePocket: { width: 0.05, from: 0.36, to: 0.74, out: [-1, 0, 0.3], lift: 0.0012 }, // on her right thigh, from and to of hip to knee
  hammerLoop: { width: 0.025, from: 0.46, to: 0.6, out: [-1, 0, -0.25], bow: 0.012, lift: 0.0012 },
  metal: '#a08d5c', // antique brass
  thread: '#c9a35a', // the gold thread denim is stitched with
};

export type DungareeParts = typeof DUNGAREE_PARTS;

/** Her body as the dungarees are cut from it, with each bone's own skin where her model has them (outfit.js bodyData). */
export type DungareesBody = ShortsBody & { boneSkins?: number[][] };

/** A shape made in the rest frame: its points and triangles, and the rim of its underside for the tests. */
export interface RimmedShape { points: V3[], tris: number[][], rim: number[] }

/** A mesh for rays: with each triangle's bounds when boxed, and where her own body's points start in it when it has them. */
type Ground = GarmentMesh & { boxes?: Float32Array, rounds?: Float64Array, bodyFrom?: number };
type Boxed = GarmentMesh & { boxes: Float32Array, rounds: Float64Array };
const isBoxed = (m: Ground): m is Boxed => !!m.boxes && !!m.rounds;

/** Where a ray met: the point as a vertex of what it met, the face's normal towards the ray, and whether it is on her body. */
interface Hit { v: GarmentVert, n: V3, onBody: boolean }

/** Something laid on the cloth: its points and triangles, with its shading and what each point is drawn as where it has them. */
export interface Piece { verts: GarmentVert[], tris: number[][], shade?: number[], tone?: number[] }

/** A strap laid over her: a ribbon along the line it took. */
export type Strap = Piece & { shade: number[], tone: number[], path: PathPoint[] };

/** A strap let down: where its clasp goes and which way is up it, and its x at the waistband. */
export type HangingStrap = Piece & { shade: number[], tone: number[], end: V3, up: V3, x: number };

/** A point along a strap's line, and the hit it was laid on. */
interface PathPoint { p: V3, h: Hit }

/** Down her right thigh: from her hip joint along to her knee, outwards, and across it. */
interface ThighFrame { hip: V3, axis: V3, out: V3, across: V3 }

/** A button or clasp laid on the cloth, as layOnCloth took it. */
export interface Hardware { kind: string, b: LayBase, make: (c: V3, n: V3) => LaidShape, lift: number, options: { flat: boolean } }

/** What buildDungarees makes (see it). */
export interface BuiltDungarees {
  shell: { verts: GarmentVert[], tris: number[][], normals: V3[] };
  shade: number[];
  legs: number[][];
  tone: number[];
  metal: number[];
  fields: BibbedFields;
  straps: ({ side: number } & Strap)[];
  hanging: HangingStrap | null;
  hardware: Hardware[];
  pockets: { bib: Piece | null, rule: Piece | null, hammerLoop: Piece | null };
  cloth: GarmentMesh;
}

/** A strap's clasp: a flat plate with a slot for its button, rest-frame points round `centre` facing `normal`, its length along `up`. */
export function claspShape(centre: V3, normal: V3, up: V3, parts: Pick<DungareeParts, 'clasp' | 'claspHole'> = DUNGAREE_PARTS): RimmedShape {
  const n = norm(normal);
  const u = norm(sub(up, scale(n, dot(up, n))));
  const r = cross(u, n);
  const ring = (w: number, h: number, c: number) => [[-w / 2 + c, h / 2], [w / 2 - c, h / 2], [w / 2, h / 2 - c], [w / 2, -h / 2 + c], [w / 2 - c, -h / 2], [-w / 2 + c, -h / 2], [-w / 2, -h / 2 + c], [-w / 2, h / 2 - c]];
  const [W, H, T] = parts.clasp;
  const [hw, hh] = parts.claspHole;
  const at = ([x, y]: number[], h: number) => add(centre, add(add(scale(r, x), scale(u, y)), scale(n, h)));
  const outer = ring(W, H, 0.006);
  const inner = ring(hw, hh, 0.004);
  const points = [...outer.map((q) => at(q, 0)), ...outer.map((q) => at(q, T)), ...inner.map((q) => at(q, T)), ...inner.map((q) => at(q, 0))];
  const tris: number[][] = [];
  const quad = (a: number, b: number, c: number, d: number) => tris.push([a, b, c], [a, c, d]);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    quad(i, j, 8 + j, 8 + i); // outer wall
    quad(8 + i, 8 + j, 16 + j, 16 + i); // top face
    quad(16 + i, 16 + j, 24 + j, 24 + i); // the slot's wall
  }
  return { points, tris, rim: [0, 1, 2, 3, 4, 5, 6, 7] };
}

/** A metal shank button: polo.js's button without its holes, its underside's rim marked for the tests. */
export function metalButtonShape(centre: V3, normal: V3, radius: number): RimmedShape {
  const { points, tris } = buttonShape(centre, normal, radius);
  return { points, tris, rim: points.map((_, i) => i).filter((i) => i % 7 === 6) };
}

/** Where a ray first meets `ground`: the point as a vertex of it, the face's normal turned towards where the ray came from, or null. */
function hitOn(ground: Ground, origin: V3, dir: V3): Hit | null {
  const hit = rayHit(isBoxed(ground) ? along(ground, origin, dir) : ground, origin, dir);
  if (!hit) return null;
  const [p0, p1, p2] = hit.tri.map((i) => ground.verts[i].rest);
  let n = norm(cross(sub(p1, p0), sub(p2, p0)));
  if (dot(n, dir) > 0) n = scale(n, -1);
  // On her own body (ground.bodyFrom: where her points start in it), not cloth: a strap there lies as far off her as her top would.
  const bodyFrom = ground.bodyFrom;
  const onBody = bodyFrom != null && hit.tri.every((i) => i >= bodyFrom);
  return { v: inTriangle(ground, hit.tri, hit.bary), n, onBody };
}

/**
 * A mesh made ready for many rays (`boxes`: each triangle's bounds), so `along` can hand rayHit only the triangles a ray's first metre passes
 * near: every ray here starts well within that of what it meets. Fitting her dungarees took 3 to 5 s with every ray trying every triangle.
 */
function boxed<M extends GarmentMesh>(mesh: M): M & Pick<Boxed, 'boxes' | 'rounds'> {
  const boxes = new Float32Array(mesh.tris.length * 6);
  mesh.tris.forEach((t, k) => {
    const [a, b, c] = t.map((i) => mesh.verts[i].rest);
    for (let e = 0; e < 3; e++) {
      boxes[k * 6 + e] = Math.min(a[e], b[e], c[e]);
      boxes[k * 6 + 3 + e] = Math.max(a[e], b[e], c[e]);
    }
  });
  // Each box's middle and the square of its half-diagonal, worked out once rather than for every ray (#2008): the same numbers.
  const rounds = new Float64Array(mesh.tris.length * 4);
  for (let k = 0; k < mesh.tris.length; k++) {
    const o = k * 6;
    const r = Math.hypot(boxes[o + 3] - boxes[o], boxes[o + 4] - boxes[o + 1], boxes[o + 5] - boxes[o + 2]) / 2;
    rounds.set([(boxes[o] + boxes[o + 3]) / 2, (boxes[o + 1] + boxes[o + 4]) / 2, (boxes[o + 2] + boxes[o + 5]) / 2, r * r], k * 4);
  }
  return { ...mesh, boxes, rounds };
}

/** The triangles of a boxed mesh near a ray's first metre (`reach`), as a mesh for rayHit. */
function along(mesh: Boxed, origin: V3, dir: V3, reach = 1): GarmentMesh {
  const end = add(origin, scale(dir, reach));
  const lo = [0, 1, 2].map((e) => Math.min(origin[e], end[e]) - 1e-4);
  const hi = [0, 1, 2].map((e) => Math.max(origin[e], end[e]) + 1e-4);
  const { boxes, rounds } = mesh;
  const [ox, oy, oz] = origin;
  const [dx, dy, dz] = dir;
  const tris: number[][] = [];
  // A ray's box is long only along it, so test against the ray's own line too: the triangle's box must reach within its half-diagonal of it.
  // Written out on numbers, as rayHit is: with a vector made for each step, this was most of the time a fitting of her dungarees took (#2008).
  for (let k = 0; k < mesh.tris.length; k++) {
    const o = k * 6;
    if (boxes[o] > hi[0] || boxes[o + 3] < lo[0] || boxes[o + 1] > hi[1] || boxes[o + 4] < lo[1] || boxes[o + 2] > hi[2] || boxes[o + 5] < lo[2]) continue;
    const q = k * 4;
    const wx = rounds[q] - ox;
    const wy = rounds[q + 1] - oy;
    const wz = rounds[q + 2] - oz;
    const s = wx * dx + wy * dy + wz * dz;
    const fx = wx - dx * s;
    const fy = wy - dy * s;
    const fz = wz - dz * s;
    if (fx * fx + fy * fy + fz * fz > rounds[q + 3]) continue;
    tris.push(mesh.tris[k]);
  }
  return { verts: mesh.verts, tris };
}

/** A vertex `by` off a hit, carried by the skin there. */
function lifted(h: Hit, by: number, edge: string | null = null): GarmentVert {
  const rest = add(h.v.rest, scale(h.n, by + (h.onBody ? BODY_LIFT : 0)));
  const v: GarmentVert = { ...h.v, rest, bind: unskin(h.v.skin, rest) };
  // A strap's edge stays one (what is under a strap is drawn: polo.js hiddenUnder); a pocket lies on the bib and hides with it.
  if (edge) v.edge = edge;
  else delete v.edge;
  return v;
}

const BODY_LIFT = 0.007; // how far off her a strap lies, beyond its own lift, where it lies on her and not on her top

/**
 * Her body, for a strap's rays where her top has a hole (it is cut away under her hair, which hangs over her shoulder): not her hair or
 * her head. Its triangles' corners are counted from `from`, after the cloth's.
 */
function withBody(ground: GarmentMesh, body: DungareesBody): Ground {
  const { verts, index, boneNames, paint } = body;
  const from = ground.verts.length;
  const dominant = (v: GarmentVert) => boneNames[v.weights.reduce((a, b) => (b[1] > a[1] ? b : a))[0]] ?? '';
  const tris = ground.tris.slice();
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    if (tri.some((i) => paint(i) === 'hair' || /Head|Neck/.test(dominant(verts[i])))) continue;
    tris.push(tri.map((i) => i + from));
  }
  return { verts: [...ground.verts, ...verts], tris, bodyFrom: from };
}

/** Two meshes as one, for rays: `a`'s points then `b`'s. */
function joined(a: GarmentMesh, b: GarmentMesh | null): GarmentMesh {
  if (!b) return a;
  return { verts: [...a.verts, ...b.verts], tris: [...a.tris, ...b.tris.map((t) => t.map((i) => i + a.verts.length))] };
}

/** A grid of rows by columns as triangles, `cols` points across. */
function gridTris(rows: number, cols: number): number[][] {
  const tris: number[][] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      tris.push([a, a + 1, a + cols], [a + 1, a + cols + 1, a + cols]);
    }
  }
  return tris;
}

/**
 * A patch laid on the cloth by rays: `at(s, t)` gives each grid point's ray ([origin, direction]) for s across and t down, both 0 to 1 at
 * `cols` and `rows`; its middle `lift` off the cloth and its edges 0.3 mm, so no gap shows at them. `shade(s, t)` its shading, and
 * `thread(s, t)` whether a point is on its stitching (TONES.thread), the gold thread denim is sewn with.
 */
function patch(
  ground: Ground,
  at: (s: number, t: number) => V3[],
  cols: number[],
  rows: number[],
  lift: number,
  shade: (s: number, t: number) => number,
  thread: (s: number, t: number) => boolean = () => false,
): Piece | null {
  const verts: GarmentVert[] = [];
  const shading: number[] = [];
  const tone: number[] = [];
  for (const t of rows) {
    for (const s of cols) {
      const [origin, dir] = at(s, t);
      const h = hitOn(ground, origin, dir);
      if (!h) return null;
      const edge = s === cols[0] || s === cols.at(-1) || t === rows[0] || t === rows.at(-1);
      verts.push(lifted(h, edge ? 0.0003 : lift));
      shading.push(shade(s, t));
      tone.push(thread(s, t) ? TONES.thread : TONES.cloth);
    }
  }
  return { verts, tris: gridTris(rows.length, cols.length), shade: shading, tone };
}

/** What each point of the dungarees is drawn as: their cloth, metal (a button or clasp) or the gold thread of their stitching. */
export const TONES = { cloth: 0, metal: 1, thread: 2 };

const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/**
 * The dungarees on her `body` (polo.js's covered body, bodyData) over `top` (the shell of the top she has on, or null), with the hip
 * opening on her left undone (`sideOpen` 1) or both (2), and her left strap let down (`strapDown`). Its bib is stood `gap` clear of the top
 * before its edges are turned in (standClear; `clear(mesh)` in its place if given). Returns { shell (with normals), shade, legs, metal (1 on a metal
 * point), fields, straps, hanging, hardware: [{ kind, b, make }] (each as layOnCloth takes it), pockets }.
 */
export function buildDungarees(
  body: DungareesBody,
  { top = null, sideOpen = 0, strapDown = false, clear = null, gap = 0.004, p = DUNGAREES, parts = DUNGAREE_PARTS }: {
    top?: GarmentMesh | null, sideOpen?: number, strapDown?: boolean, clear?: ((mesh: GarmentMesh) => void) | null, gap?: number, p?: DungareesCut, parts?: DungareeParts,
  } = {},
): BuiltDungarees {
  const stand = (mesh: GarmentMesh) => {
    hangFromBust(mesh, body, parts);
    if (top) standClear(mesh, top, body.waist, gap);
  };
  const base = buildShorts(body, p, { tucked: true, sideOpen, clear: clear ?? stand });
  const F = base.fields;
  const { bones, waist } = body;
  if (top) {
    carryAsTop(base.shell, top, waist, body.boneNames);
    const seam = new Set(base.seam);
    base.shell.normals = smoothNormals({ ...base.shell, tris: base.shell.tris.filter((t) => !seam.has(t)) });
  }
  const neck = bones.Neck;
  const hips = bones.Hips ?? bones.Spine;
  // Its outside, for rays: not the strips turned in at its edges.
  const cloth = { verts: base.shell.verts, tris: base.shell.tris.filter((t) => t.every((i) => !base.shell.verts[i].apart)) };
  // For rays, only the faces round where each thing goes, so each ray tries a few thousand triangles rather than all of hers and her clothes'.
  const near = <M extends GarmentMesh>(mesh: M, keep: (r: V3) => boolean): M => ({ ...mesh, tris: mesh.tris.filter((t) => t.some((i) => keep(mesh.verts[i].rest))) });
  const ground = boxed(near(withBody(joined(cloth, top), body), (r) => r[1] > waist - 0.05)); // the straps'
  const bibCloth = boxed(near(cloth, (r) => r[1] > waist - 0.03 && r[2] > hips[2]));
  const hipCloth = boxed(near(cloth, (r) => Math.abs(r[0] - hips[0]) > 0.05 && r[1] > waist - 0.15 && r[1] < waist + 0.03));
  const backCloth = boxed(near(cloth, (r) => r[2] < hips[2] + 0.05 && r[1] < waist + 0.03));
  const rightLeg = boxed(near(cloth, (r) => r[0] < hips[0] && r[1] < waist));
  const pieces: { piece: Piece, metal: number, shade: number[], side: number }[] = [];
  const put = <P extends Piece>(piece: P | null, { metal = 0, shade = null, side = 1 }: { metal?: number, shade?: number[] | null, side?: number } = {}): P | null => {
    if (piece) pieces.push({ piece, metal, shade: shade ?? piece.shade ?? piece.verts.map(() => 1), side });
    return piece;
  };
  const hardware: Hardware[] = [];
  const lay = (kind: string, b: LayBase, make: (c: V3, n: V3) => LaidShape) => {
    const lift = 0.0003;
    const options = { flat: true };
    const { shape, lay: place } = layOnCloth(b, make, lift, options);
    const laid = place(shape.points);
    const verts = laid.map((q) => ({ bind: q.bind, rest: q.rest ?? applySkin(q.skin, q.bind), weights: q.weights, skin: q.skin, normal: b.normal }));
    hardware.push({ kind, b, make, lift, options });
    put({ verts, tris: shape.tris }, { metal: 1 });
  };
  const on = (h: Hit, where: GarmentMesh): LayBase => ({ centre: h.v.rest, normal: h.n, on: where, anchor: h.v });

  // The bib's buttons at its top corners, and the clasps over them.
  const { top: bibTop, x0, half } = F.bib;
  const front = bones.Neck[2] + 0.5;
  const corner = (side: number) => hitOn(bibCloth, [x0 + side * (half - parts.claspIn), bibTop - parts.claspDown, front], [0, 0, -1]);
  const corners: Record<number, Hit | null> = { 1: corner(1), [-1]: corner(-1) };
  for (const side of [1, -1]) {
    const h = corners[side];
    if (h) lay('bibButton', on(h, bibCloth), (c, n) => metalButtonShape(c, n, parts.buttonRadius));
  }

  // The straps, or one of them let down.
  const straps: ({ side: number } & Strap)[] = [];
  for (const side of [1, -1]) {
    const h = corners[side];
    if (!h) continue;
    const down = strapDown && side === 1;
    const xEnd = neck[0] - side * parts.strapBack;
    if (down) continue;
    const claspTop = h.v.rest[1] + parts.clasp[1] / 2;
    const path = strapPath(ground, body, { side, x: h.v.rest[0], y: claspTop, xEnd, yEnd: waist - 0.012, parts });
    if (!path) continue;
    const strap = ribbon(ground, path, parts, side);
    straps.push({ side, ...strap });
    put(strap, { side });
    lay('clasp', on(h, bibCloth), (c, n) => claspShape(c, n, sub(path[1].p, path[0].p), parts));
  }
  let hanging: HangingStrap | null = null;
  if (strapDown) {
    hanging = hangingStrap(backCloth, body, neck[0] - parts.strapBack, parts);
    if (hanging) {
      const hung = hanging;
      put(hung);
      const end = hung.end;
      // Its last point: hangingStrap makes at least four rows of them.
      const anchor = hung.verts[hung.verts.length - 1];
      lay('clasp', { centre: end, normal: [0, 0, -1], on: hung, anchor }, (c, n) => claspShape(c, n, hung.up, parts));
    }
  }

  // Two buttons at each hip's opening, on the front's edge.
  const o = p.opening;
  const gape = (y: number) => o.gap * smooth01((y - (waist - o.depth)) / o.depth);
  for (const side of [1, -1]) {
    for (const below of parts.sideButtons) {
      const y = waist - below;
      const z = hips[2] + o.forward + parts.sideButtonForward + (F.open(side) ? gape(y) : 0);
      const h = hitOn(hipCloth, [hips[0] + side * 0.5, y, z], [-side, 0, 0]);
      if (h) lay('sideButton', on(h, hipCloth), (c, n) => metalButtonShape(c, n, parts.sideButtonRadius));
    }
  }

  // The bib's patch pocket, split for a pencil on her right, its top hem a shade paler and its edges stitched.
  const pk = parts.pocket;
  const pocketTop = bibTop - pk.below;
  const split = Math.round((pk.pencil / pk.width) * 1000) / 1000;
  // Its stitching a line of gold thread just in from its sides and bottom and down the pencil's split.
  const r3 = (s: number) => Math.round(s * 1000) / 1000;
  // Each stitch line a column (or row) of thread with plain cloth a hair either side, so the gold stays a thin line.
  const lined = (lines: number[], g: number) => lines.flatMap((l) => [l - g, l, l + g]);
  const sCols = [0.04, 0.96, split];
  const tRows = [0.12, 0.95];
  const pocketCols = [...new Set([...steps(8), ...lined(sCols, 0.01)].map(r3))].sort((a, b) => a - b);
  const pocketRows = [...new Set([0, 0.06, ...steps(6).slice(1), ...lined(tRows, 0.012)].map(r3))].sort((a, b) => a - b);
  const on3 = (x: number, list: number[]) => list.some((l) => Math.abs(x - r3(l)) < 1e-6);
  const pocket = put(
    patch(
      bibCloth,
      (s, t) => [[x0 - pk.width / 2 + s * pk.width, pocketTop - t * pk.height, front], [0, 0, -1]],
      pocketCols,
      pocketRows,
      pk.lift,
      (s, t) => (t <= 0.06 ? 1.12 : s === 0 || s === 1 || t === 1 ? parts.edgeShade : 1),
      (s, t) => (t >= 0.12 && t <= 0.95 && on3(s, sCols)) || (on3(t, tRows) && s >= 0.04 && s <= 0.96),
    ),
  );

  // The rule pocket and the hammer loop on her right leg.
  const thigh = (q: { out: V3 }): ThighFrame => {
    const hip = bones.RightUpLeg;
    const knee = bones.RightLeg;
    const axis = sub(knee, hip);
    const out = norm(sub(q.out, scale(norm(axis), dot(q.out, norm(axis)))));
    const across = norm(cross(axis, out));
    return { hip, axis, out, across };
  };
  const rp = parts.rulePocket;
  const R = thigh(rp);
  const rulePocket = put(
    patch(
      rightLeg,
      (s, t) => [add(add(add(R.hip, scale(R.axis, rp.from + t * (rp.to - rp.from))), scale(R.across, (s - 0.5) * rp.width)), scale(R.out, 0.4)), scale(R.out, -1)],
      [...new Set([0, 0.25, 0.5, 0.75, 1, ...lined([0.12, 0.88], 0.04)].map(r3))].sort((a, b) => a - b),
      [...new Set([0, 0.04, ...steps(10).slice(1), ...lined([0.07, 0.97], 0.005)].map(r3))].sort((a, b) => a - b),
      rp.lift,
      (s, t) => (t <= 0.04 ? 1.12 : s === 0 || s === 1 || t === 1 ? parts.edgeShade : 1),
      (s, t) => (t >= 0.07 && t <= 0.97 && on3(s, [0.12, 0.88])) || (on3(t, [0.07, 0.97]) && s >= 0.12 && s <= 0.88),
    ),
    { side: -1 },
  );
  const hl = parts.hammerLoop;
  const L = thigh(hl);
  const loop = hammerLoop(rightLeg, L, hl);
  put(loop, { side: -1 });

  // All one piece: the cloth, then what is laid on it, each with its normals, shading and whether it is metal.
  const verts = base.shell.verts.slice();
  const tris = base.shell.tris.slice();
  const normals = base.shell.normals.slice();
  const shade = base.shade.slice();
  const legs = base.legs.slice();
  const metal = verts.map(() => 0);
  for (const { piece, metal: m, shade: s, side } of pieces) {
    const from = verts.length;
    verts.push(...piece.verts);
    tris.push(...piece.tris.map((t) => t.map((i) => i + from)));
    normals.push(...smoothNormals(piece));
    shade.push(...s);
    // Off her legs' look (no knee creases, fade or seam: those are found by how far down her leg a point is).
    legs.push(...piece.verts.map(() => [-1, 0, side, 3]));
    metal.push(...piece.verts.map((_, i) => piece.tone?.[i] ?? m));
  }
  // The lines drawn into the cloth for its shading (its waistband's, its bib's hem, the laps at her hips) are not its edges: nothing over or
  // under it may take them for one (polo.js hiddenUnder leaves what is under an edge drawn).
  for (const v of base.shell.verts) if (v.edge === 'band' || v.edge === 'bibHem' || v.edge === 'seamStrip' || v.edge === 'hemBand') delete v.edge;
  const shell = { verts, tris, normals };
  return { shell, shade, legs, tone: metal, metal: metal.map((t) => (t === TONES.metal ? 1 : 0)), fields: F, straps, hanging, hardware, pockets: { bib: pocket, rule: rulePocket, hammerLoop: loop }, cloth };
}

/**
 * A strap's line over her: up her front from its clasp's top (`x`, `y`) by rays from in front, over her shoulder by rays all round a
 * line through it front to back (as the crop-top's straps are laid, crop.js), and down her back by rays from behind to the waistband at
 * (`xEnd`, `yEnd`), crossing her middle on the way. Each point { p, h } (h the hit it was laid on).
 */
function strapPath(
  ground: Ground,
  body: DungareesBody,
  { side, x, y, xEnd, yEnd, parts }: { side: number, x: number, y: number, xEnd: number, yEnd: number, parts: DungareeParts },
): PathPoint[] | null {
  const neck = body.bones.Neck;
  const xs = neck[0] + side * parts.strapShoulder;
  const cy = neck[1] - 0.07;
  const cz = neck[2];
  // Round her shoulder first, at its own x, to find how high it goes; then the line's x from that.
  const arc: number[] = [];
  for (let a = -0.2; a <= Math.PI + 0.45; a += 0.02) arc.push(a);
  const ray = (a: number, px: number) => {
    const d = [0, Math.sin(a), Math.cos(a)];
    const h = hitOn(ground, [px, cy + d[1] * 0.4, cz + d[2] * 0.4], scale(d, -1));
    if (!h) return null;
    // Only her near side: a low ray can slip under her and meet her far side.
    const back = norm([0, h.v.rest[1] - cy, h.v.rest[2] - cz]);
    return back[1] * d[1] + back[2] * d[2] < 0.7 ? null : h;
  };
  const firsts = arc.map((a) => ray(a, xs));
  const yTop = Math.max(...firsts.filter((h): h is Hit => !!h).map((h) => h.v.rest[1]));
  if (!Number.isFinite(yTop)) return null;
  const frontX = (py: number) => lerp([x], [xs], smooth01((py - y) / Math.max(0.01, yTop - y)))[0];
  // Crossing over her shoulder blades, a third of the way down, as braces do, then on to the waistband.
  const backX = (py: number) => xs + (xEnd - xs) * Math.max(0, Math.min(1, (yTop - py) / Math.max(0.01, yTop - yEnd))) ** 0.6;
  const path: PathPoint[] = [];
  const push = (h: Hit | null) => {
    if (h && (!path.length || Math.hypot(...sub(h.v.rest, path[path.length - 1].p)) > 0.004)) path.push({ p: h.v.rest, h });
  };
  // Up her front from the clasp.
  for (let py = y; py < cy; py += 0.008) push(hitOn(ground, [frontX(py), py, cz + 0.5], [0, 0, -1]));
  // Over her shoulder.
  let lowBack: number | null = null;
  arc.forEach((a, k) => {
    const first = firsts[k];
    if (!first) return;
    const py = first.v.rest[1];
    const behind = a > Math.PI / 2;
    if (!behind && py < cy) return;
    if (behind && py < cy - 0.02) return;
    const h = ray(a, behind ? backX(py) : frontX(py));
    if (!h) return;
    push(h);
    if (behind) lowBack = h.v.rest[1];
  });
  // Down her back to the waistband.
  for (let py = (lowBack ?? cy) - 0.008; py >= yEnd; py -= 0.008) push(hitOn(ground, [backX(py), py, cz - 0.5], [0, 0, 1]));
  return path.length > 8 ? fillGaps(ground, path) : null;
}

/**
 * Where two points along a strap's line are far apart (over the top of her shoulder, where a ray from round her line can slip past her top's
 * neckline), points between them laid by rays in along their facing, so the strap follows her over it rather than running straight across.
 */
function fillGaps(ground: Ground, path: PathPoint[], most = 0.012): PathPoint[] {
  for (let round = 0; round < 4; round++) {
    const out = [path[0]];
    let added = false;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const gap = Math.hypot(...sub(b.p, a.p));
      if (gap > most) {
        const m = scale(add(a.p, b.p), 0.5);
        const n = norm(add(a.h.n, b.h.n));
        const h = hitOn(ground, add(m, scale(n, 0.06)), scale(n, -1));
        if (h && Math.hypot(...sub(h.v.rest, m)) < gap * 0.6) {
          out.push({ p: h.v.rest, h });
          added = true;
        }
      }
      out.push(b);
    }
    path = out;
    if (!added) break;
  }
  return path;
}

/**
 * A strap as a ribbon along its path, `strapWidth` across, its stitched edges a shade darker, each point laid on what is under it and
 * lifted off it; her left one a little further off down her back, so it lies over the other where they cross.
 */
function ribbon(ground: Ground, path: PathPoint[], parts: DungareeParts, side: number): Strap {
  const cols = strapCols(parts);
  const offsets = cols.map((c) => c.o);
  const verts: GarmentVert[] = [];
  const shade: number[] = [];
  const tone: number[] = [];
  const neckBack = path.reduce((m, q) => Math.max(m, q.p[1]), -Infinity);
  path.forEach((q, i) => {
    const prev = path[Math.max(0, i - 1)].p;
    const next = path[Math.min(path.length - 1, i + 1)].p;
    const along = norm(sub(next, prev));
    const n = q.h.n;
    const across = norm(cross(n, along));
    const onBack = q.p[2] < path[0].p[2] - 0.12 && q.p[1] < neckBack - 0.04;
    const lift = parts.strapLift + (side === 1 && onBack ? parts.strapCross : 0);
    for (const c of cols) {
      const at = add(q.p, scale(across, c.o));
      const hit = hitOn(ground, add(at, scale(n, 0.06)), scale(n, -1)) ?? q.h; // from well out: over an open plaid's front stood off her polo
      // As far from the middle as it should be, wherever her curve over her shoulder put the ray's hit.
      const towards = sub(hit.v.rest, q.p);
      const h = c.o && Math.hypot(...towards) > 1e-6 ? { ...hit, v: { ...hit.v, rest: add(q.p, scale(norm(towards), Math.abs(c.o))) } } : hit;
      verts.push(lifted(h, lift, 'strap'));
      shade.push(c.shade);
      tone.push(c.tone);
    }
  });
  return { verts, tris: gridTris(path.length, offsets.length), shade, tone, path };
}

/** A strap's points across it, from her right edge to her left: its edges a shade darker, and a line of gold stitching in from each. */
export function strapCols(parts: Pick<DungareeParts, 'strapWidth' | 'stitch' | 'edgeShade'>): { o: number, shade: number, tone: number }[] {
  const w = parts.strapWidth / 2;
  const s = parts.stitch;
  return [
    { o: -w, shade: parts.edgeShade, tone: TONES.cloth },
    { o: -w + s / 2, shade: 1, tone: TONES.thread },
    { o: -w + s, shade: 1, tone: TONES.cloth },
    { o: w - s, shade: 1, tone: TONES.cloth },
    { o: w - s / 2, shade: 1, tone: TONES.thread },
    { o: w, shade: parts.edgeShade, tone: TONES.cloth },
  ];
}

/**
 * A strap let down: a ribbon hanging from the back of the waistband (`x`) down over her seat and on straight down behind her thigh, off
 * her by `hangLift`, skinned to her hips at the top and as the cloth under it lower down. `end` is where its clasp goes.
 */
function hangingStrap(cloth: Ground, body: DungareesBody, x: number, parts: DungareeParts): HangingStrap | null {
  const { bones, waist, boneNames, boneSkins } = body;
  const hipsBone = boneNames.indexOf('Hips');
  const cols = strapCols(parts);
  const offsets = cols.map((c) => c.o);
  const verts: GarmentVert[] = [];
  const shade: number[] = [];
  const tone: number[] = [];
  let z = Infinity;
  let rows = 0;
  // Down the back of her right thigh: from where it is sewn on, in over the middle of her leg as it falls, so it hangs behind her and not
  // in the gap between her legs.
  const legX = (y: number) => {
    const [a, b] = y > bones.RightLeg[1] ? [bones.RightUpLeg, bones.RightLeg] : [bones.RightLeg, bones.RightFoot];
    return a[0] + ((b[0] - a[0]) * (a[1] - y)) / (a[1] - b[1] || 1);
  };
  for (let y = waist - 0.004; y >= waist - parts.hang - 1e-6; y -= 0.012) {
    const xr = x + (legX(y) - x) * smooth01((waist - 0.04 - y) / 0.2);
    const hits = offsets.map((o) => hitOn(cloth, [xr + o, y, bones.Hips[2] - 0.5], [0, 0, 1]));
    const mid = hits[2] ?? hits[3];
    if (!mid) break;
    // Down over her seat and the back of her thigh, lying on them: hung straight down from the fullest of her seat, it stood off the back of
    // her thigh, and sat down that went 5 to 10 cm into what she sat on.
    z = Math.min(...hits.filter((h): h is Hit => !!h).map((h) => h.v.rest[2] - parts.hangLift));
    const t = smooth01((waist - 0.004 - y) / parts.hipsFrom); // her hips' alone where it is sewn on, at the waistband
    const hipSkin = hipsBone >= 0 && boneSkins ? boneSkins[hipsBone] : mid.v.skin;
    const skin = lerp(hipSkin, mid.v.skin, t);
    const weights = hipsBone >= 0 ? blendWeights([[hipsBone, 1]], mid.v.weights, t) : mid.v.weights;
    cols.forEach((c) => {
      const rest = [xr + c.o, y, z];
      verts.push({ rest, bind: unskin(skin, rest), skin, weights, normal: mid.v.normal, edge: 'strap' });
      shade.push(c.shade);
      tone.push(c.tone);
    });
    rows++;
  }
  if (rows < 4) return null;
  const tris = gridTris(rows, offsets.length);
  // Its clasp over the middle of its end, along it as it slants in towards her thigh.
  const mid = (row: number) => scale(add(verts[row * cols.length].rest, verts[row * cols.length + cols.length - 1].rest), 0.5);
  const [low, high] = [mid(rows - 1), mid(Math.max(0, rows - 5))];
  const up = norm(sub(high, low));
  const end = add(low, scale(up, parts.clasp[1] / 2 + 0.004));
  return { verts, tris, shade, tone, end, up, x };
}

/**
 * Below her bust the bib falls towards the waistband as stiff denim does, rather than following her in under it: each point on her front
 * between her waist and her bust's fullest brought forward to no further back than a line falling `hangSlope` back for each metre down
 * from the fullest point above it, by at most `hangMax`, less towards the waistband, which stays on her. Evened out between neighbours.
 */
function hangFromBust(mesh: GarmentMesh, body: DungareesBody, parts: DungareeParts): void {
  const bust = bustOf(body);
  const hips = body.bones.Hips ?? body.bones.Spine;
  if (!bust) return;
  const { waist } = body;
  const front = (v: GarmentVert) => v.rest[2] > hips[2] && v.rest[1] > waist && v.rest[1] < bust.y + 0.06;
  const BIN = 0.012;
  const bins = new Map<number, GarmentVert[]>();
  mesh.verts.forEach((v) => {
    if (!front(v)) return;
    const k = Math.floor(v.rest[0] / BIN);
    let bin = bins.get(k);
    if (!bin) bins.set(k, (bin = []));
    bin.push(v);
  });
  const by = mesh.verts.map((v) => {
    if (!front(v) || v.rest[1] >= bust.y) return 0;
    const k = Math.floor(v.rest[0] / BIN);
    let want = -Infinity;
    for (const j of [k - 1, k, k + 1]) {
      for (const u of bins.get(j) ?? []) if (u.rest[1] >= v.rest[1]) want = Math.max(want, u.rest[2] - parts.hangSlope * (u.rest[1] - v.rest[1]));
    }
    const fade = smooth01((v.rest[1] - waist) / 0.1);
    return Math.max(0, Math.min(parts.hangMax, want - v.rest[2])) * fade;
  });
  const nbrs = mesh.verts.map(() => new Set<number>());
  for (const t of mesh.tris) for (const a of t) for (const b of t) if (a !== b) nbrs[a].add(b);
  let even = by;
  for (let pass = 0; pass < 6; pass++) even = even.map((x, i) => (nbrs[i].size ? (x + [...nbrs[i]].reduce((s, j) => s + even[j], 0) / nbrs[i].size) / 2 : x));
  mesh.verts.forEach((v, i) => {
    if (even[i] < 1e-5) return;
    v.rest = add(v.rest, [0, 0, even[i]]);
    v.bind = unskin(v.skin, v.rest);
  });
}

/**
 * The bib stood at least `gap` clear of the top under it, as she stands (#870): each of its points above her waist out along its facing by
 * as much as the top there needs, measured by a ray from outside, then those amounts evened out between neighbours (never less than a point
 * needs), so the bib moves out as one smooth piece rather than point by point into folds. Changes `mesh` (bind and rest) in place.
 */
export function standClear(mesh: GarmentMesh, top: GarmentMesh, waist: number, gap = 0.004, passes = 12): number {
  const facing = (v: GarmentVert) => norm(applySkinDir(v.skin, v.normal));
  const mine = mesh.verts.map((v) => v.rest[1] > waist - 0.02);
  // Only the top's faces round the bib, so each ray tries a few thousand triangles rather than all of them.
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  mesh.verts.forEach((v, i) => {
    if (!mine[i]) return;
    for (let k = 0; k < 3; k++) [lo[k], hi[k]] = [Math.min(lo[k], v.rest[k] - 0.06), Math.max(hi[k], v.rest[k] + 0.06)];
  });
  const inBox = (q: V3) => q.every((x, k) => x >= lo[k] && x <= hi[k]);
  const near = boxed({ verts: top.verts, tris: top.tris.filter((t) => t.some((i) => inBox(top.verts[i].rest))) });
  // Looked at along its facing and from in front and either side as well: along its facing alone, a plaid hanging off her below her bust
  // and an open one's fronts stood out past the bib's edges seen from in front. Each as far out along its facing as the top is.
  const looks = [[0, 0, 1], [0.5, 0, 0.866], [-0.5, 0, 0.866]];
  const need = mesh.verts.map((v, i) => {
    if (!mine[i]) return 0;
    const n = facing(v);
    let most = 0;
    for (const d of [n, ...looks]) {
      const c = dot(d, n);
      if (c < 0.3) continue;
      const from = add(v.rest, scale(d, 0.06));
      const hit = rayHit(along(near, from, scale(d, -1), 0.15), from, scale(d, -1));
      if (!hit) continue;
      // Only the top right over this point: a slanting ray under her bust met the breast above it, well off to one side.
      const off = 0.06 - hit.t;
      if (Math.abs(off) * Math.sqrt(Math.max(0, 1 - c * c)) > 0.01) continue;
      most = Math.max(most, off * c + gap); // how far out of the bib the top is there, and the gap
    }
    return most;
  });
  const nbrs = mesh.verts.map(() => new Set<number>());
  for (const t of mesh.tris) for (const a of t) for (const b of t) if (a !== b) nbrs[a].add(b);
  let by = need.slice();
  for (let pass = 0; pass < passes; pass++) {
    by = by.map((x, i) => {
      if (!mine[i] || !nbrs[i].size) return x;
      const avg = [...nbrs[i]].reduce((s, j) => s + by[j], 0) / nbrs[i].size;
      // Raised towards its neighbours, but never far past what it needs: spread from where an open plaid's front stood out, the whole bib
      // came out through a jumper over it.
      return Math.min(need[i] + 0.006, Math.max(need[i], (x + avg) / 2));
    });
  }
  mesh.verts.forEach((v, i) => {
    if (!by[i]) return;
    v.rest = add(v.rest, scale(facing(v), by[i]));
    v.bind = unskin(v.skin, v.rest);
  });
  return by.filter(Boolean).length;
}

/**
 * The bib carried by her as the top under it is: each point above her waist takes the skin of the top's nearest point, blended in over
 * the waistband. Carried as her body is under it, leant to the bars the top (its skin evened out) and the bib (her own) moved apart, and
 * the top came 6 cm through the bib.
 */
function carryAsTop(shell: GarmentMesh, top: GarmentMesh, waist: number, boneNames: string[]): void {
  const size = 0.03;
  const key = (q: V3) => q.map((x) => Math.floor(x / size)).join();
  const grid = new Map<string, GarmentVert[]>();
  // Only cloth her body carries: a plaid's sleeve rolled to her elbow is beside her waist, and the bib's sides went with her arms.
  const arm = (u: GarmentVert) => u.weights.reduce((s, [b, w]) => s + (/Arm|Hand/.test(boneNames[b] ?? '') ? w : 0), 0);
  for (const u of top.verts) {
    if (u.apart || !u.skin || arm(u) > 0.5) continue; // (her chest by her armpit is partly her arm's, and the bib's corner goes with it)
    const k = key(u.rest);
    let cell = grid.get(k);
    if (!cell) grid.set(k, (cell = []));
    cell.push(u);
  }
  for (const v of shell.verts) {
    const t = smooth01((v.rest[1] - waist) / 0.04);
    if (t <= 0) continue;
    const [i0, j0, k0] = v.rest.map((x) => Math.floor(x / size));
    let best: GarmentVert | null = null;
    let d2 = Infinity;
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (let k = k0 - 1; k <= k0 + 1; k++) {
      for (const u of grid.get(`${i},${j},${k}`) ?? []) {
        const d = sub(u.rest, v.rest);
        const e = dot(d, d);
        if (e < d2) [best, d2] = [u, e];
      }
    }
    if (!best) continue;
    v.skin = lerp(v.skin, best.skin, t);
    v.weights = blendWeights(v.weights, best.weights, t);
    v.bind = unskin(v.skin, v.rest);
  }
}

/** The hammer loop:a short strip of the cloth sewn at both ends down the outside of her thigh, bowed out between them. */
function hammerLoop(cloth: Ground, L: ThighFrame, q: DungareeParts['hammerLoop']): Piece | null {
  const verts: GarmentVert[] = [];
  const shade: number[] = [];
  const ts = steps(8);
  const ss = [0, 0.15, 0.85, 1];
  for (const t of ts) {
    for (const s of ss) {
      const at = add(add(add(L.hip, scale(L.axis, q.from + t * (q.to - q.from))), scale(L.across, (s - 0.5) * q.width)), scale(L.out, 0.4));
      const h = hitOn(cloth, at, scale(L.out, -1));
      if (!h) return null;
      verts.push(lifted(h, q.lift + q.bow * Math.sin(Math.PI * t)));
      shade.push(s === 0 || s === 1 ? DUNGAREE_PARTS.edgeShade : 1);
    }
  }
  return { verts, tris: gridTris(ts.length, ss.length), shade };
}
