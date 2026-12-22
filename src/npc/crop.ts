// Jess's string crop-top, for a very warm day: a narrow band round her bust, thinner still round her back like a bra's, held up by
// two string straps over her shoulders. Both are laid on her by rays (garmentMesh.ts) rather than cut from her body like the polo,
// since they're far narrower than her triangles. Pure, on plain data. Everything else on
// her top half is bare (outfit.js paints the body's shirt band her skin colour under it).

import { cleavageShade } from './cleavage.ts';
import { smoothNormals, unskin, applySkinDir, rayHit, rayCaster, inTriangle, vec } from './garmentMesh.ts';
import type { V3, GarmentVert, GarmentMesh, BodyData } from './garmentMesh.ts';

const { add, scale, norm } = vec;

type CropParams = typeof CROP;

/** A point of her bust. */
interface BustPoint { x: number, y: number, z: number }

/** The fullest part of her bust, and each breast's own (see bustOf). */
export interface Bust extends BustPoint { sides?: { left?: BustPoint, right?: BustPoint } }

/** The band's line round her (see cropFields), and the middle of her torso once middleOf has measured it. */
export interface CropFields {
  bust: Bust;
  band(v: { rest: V3 }): number;
  field(v: { rest: V3 }): number;
  top(r: V3): number;
  under(r: V3): number;
  cx?: number;
  cz?: number;
}

/** A garment piece with a shade for each point. */
interface ShadedMesh extends GarmentMesh { shade: number[] }

const smooth01 = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export const CROP = {
  ease: 0.013, // how far it stands off her (1 cm before Jess went up to 1.5: skin came through low on her side, #1636)
  top: 0.04, // at her front, its top edge this far above the fullest part of her bust
  under: 0.09, // and its bottom edge this far below it: under her bust's lowest point, about 7.5 cm below its fullest (#1143)
  backTop: -0.022, // round her back, a narrow band: its top this far above her bust's height (below it)
  backUnder: 0.04, // and its bottom
  strapAcross: 0.07, // the straps this far either side of her front's middle (at the band's top), over her shoulders
  strapWidth: 0.0025, // half the width of a strap: a string
  grooveWidth: 0.025, // the drawn cleavage (cleavage.js) reaches this far either side of the line between her apexes
  grooveHeight: 0.09, // and this far up from the band's top
  grooveShadow: 0.8, // darkening its middle by this much, full over the lower part and fading out at the top
  strapLift: 0.0035, // how far it lies off her skin
};

/** The fullest part of her bust as she stands: the furthest-forward point of her chest ({ y, z, x, sides: { left, right } }), or null. */
export function bustOf(body: Pick<BodyData, 'bones' | 'boneNames' | 'verts'>): Bust | null {
  const { bones, boneNames } = body;
  const neck = bones.Neck;
  const torso = (v: GarmentVert) => v.weights.reduce((s, [b, w]) => s + (/Spine|Hips/.test(boneNames[b]) ? w : 0), 0);
  let best: Bust | null = null;
  const sides: { left?: BustPoint, right?: BustPoint } = {}; // each breast's own furthest-forward point: her mesh has them at different heights
  for (const v of body.verts) {
    const r = v.rest;
    if (torso(v) < 0.6 || r[2] <= neck[2] || r[1] > neck[1] - 0.06 || r[1] < neck[1] - 0.35 || Math.abs(r[0] - neck[0]) > 0.14) continue;
    if (!best || r[2] > best.z) best = { y: r[1], z: r[2], x: r[0] };
    const k = r[0] > neck[0] ? 'left' : 'right';
    const had = sides[k];
    if (!had || r[2] > had.z) sides[k] = { x: r[0], y: r[1], z: r[2] };
  }
  if (best && sides.left && sides.right) best.sides = sides;
  return best;
}

/** The line the band is cut along, as a field (below 0 inside), and the height of its top edge round her (`top(rest)`). */
export function cropFields(body: Pick<BodyData, 'bones' | 'boneNames' | 'verts'>, p: CropParams = CROP): CropFields | null {
  const neck = body.bones.Neck;
  const bust = bustOf(body);
  if (!bust) return null;
  const F: { cx?: number, cz?: number } = {};
  const front = (r: V3) => {
    const dx = r[0] - (F.cx ?? neck[0]);
    const dz = r[2] - (F.cz ?? neck[2]);
    const rad = Math.hypot(dx, dz);
    return rad > 1e-6 ? (dz / rad + 1) / 2 : 0.5; // 1 at her front, 0 at her back
  };
  // Her breasts aren't level in the mesh (the left apex is over a centimetre higher), so the band's height follows a smooth blend
  // of the two, fading out round to her back, or it cuts one breast's top and leaves the other's bare.
  const tilt = (r: V3) => {
    const { left, right } = bust.sides ?? {};
    if (!left || !right || left.x - right.x < 1e-3) return 0;
    const t = Math.min(1, Math.max(0, (r[0] - right.x) / (left.x - right.x)));
    return (right.y + (left.y - right.y) * t * t * (3 - 2 * t) - bust.y) * front(r);
  };
  const top = (r: V3) => bust.y + tilt(r) + p.backTop + (p.top - p.backTop) * front(r);
  const under = (r: V3) => bust.y + tilt(r) - p.backUnder - (p.under - p.backUnder) * front(r);
  const band = (v: { rest: V3 }) => Math.max(v.rest[1] - top(v.rest), under(v.rest) - v.rest[1]);
  return Object.assign(F, { bust, band, top, under, field: band });
}

/** Builds it: { shell, shade } like the polo's, or null if her body has no bust to measure from. */
export function buildCropTop(
  body: BodyData,
  p: CropParams = CROP,
): { shell: GarmentMesh & { normals: V3[] }, shade: number[], bust: Bust, groove: ShadedMesh | null } | null {
  const F = cropFields(body, p);
  if (!F) return null;
  const all: GarmentVert[] = [];
  const tris: number[][] = [];
  const shade: number[] = [];
  const put = (piece: GarmentMesh, k: number | ((v: GarmentVert) => number) = 1) => {
    const base = all.length;
    for (const v of piece.verts) {
      all.push(v);
      shade.push(typeof k === 'function' ? k(v) : k);
    }
    for (const t of piece.tris) tris.push(t.map((i) => i + base));
  };
  const torso = skinAround(body, F, 'any');
  middleOf(body, F, p, torso);
  put(buildBand(body, F, p, torso));
  // The straps, from the band's top at her front, over each shoulder, to its top at her back.
  for (const strap of buildStraps(body, F, p, skinAround(body, F, 'all'))) put(strap);
  const mesh = { verts: all, tris };
  const shell = { ...mesh, normals: smoothNormals(mesh) };
  return { shell, shade, bust: F.bust, groove: buildGroove(body, F, p, torso) };
}

/**
 * Her cleavage, drawn on as the open polo's is (polo.js): her body is a few flat faces there with no dip of its own, so a strip of
 * her skin's own colour is laid 1.5 mm over it, up from the band's top between her breasts, shaded dark down its middle and
 * fading out towards the top. Returns { verts, tris, shade } (skin-coloured, shade multiplies it), or null with no bust to go by.
 */
export function buildGroove(body: BodyData, F: CropFields, p: CropParams = CROP, ground: GarmentMesh = skinAround(body, F, 'any')): ShadedMesh | null {
  const { left, right } = F.bust.sides ?? {};
  if (!left || !right) return null;
  const x0 = (left.x + right.x) / 2;
  const COLS = 9;
  const ROWS = 8;
  const verts: GarmentVert[] = [];
  const shade: number[] = [];
  for (let r = 0; r <= ROWS; r++) {
    for (let c = 0; c <= COLS; c++) {
      const u = (c / COLS) * 2 - 1; // -1 to 1 across
      const x = x0 + u * p.grooveWidth;
      const y = F.top([x, 0, F.bust.z]) - 0.01 + (r / ROWS) * p.grooveHeight;
      const hit = rayHit(ground, [x, y, F.bust.z + 0.4], [0, 0, -1]);
      if (!hit) return null;
      const v = onSkin(ground, hit);
      const rest = add(v.rest, scale(norm(applySkinDir(v.skin, v.normal)), 0.003));
      verts.push({ ...v, rest, bind: unskin(v.skin, rest), normal: norm(applySkinDir(v.skin, v.normal)) });
      shade.push(cleavageShade(u * p.grooveWidth, F.top([x, 0, F.bust.z]) + 0.7 * p.grooveHeight - y, { strength: p.grooveShadow, width: p.grooveWidth, fade: 0.6 * p.grooveHeight }));
    }
  }
  const tris: number[][] = [];
  const at = (r: number, c: number) => r * (COLS + 1) + c;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) tris.push([at(r, c), at(r, c + 1), at(r + 1, c)], [at(r, c + 1), at(r + 1, c + 1), at(r + 1, c)]);
  }
  return { verts, tris, shade };
}

/** The point of her skin a ray hit (garmentMesh.js inTriangle, which takes the three weights apart). */
function onSkin(ground: GarmentMesh, hit: { tri: number[], bary: number[] }): GarmentVert {
  const [b0, b1, b2] = hit.bary;
  return inTriangle(ground, hit.tri, [b0, b1, b2]);
}

/**
 * Her skin round her chest and shoulders, for rays: not her hair or head (a bob hangs down to her shoulders), nor her arms. The
 * band leaves out any triangle her arm has a corner in (`arms: 'any'`), so its rings don't reach out round her upper arms; the
 * straps keep those where her side joins her arm (`'all'`: only triangles wholly her arm's), or a ray slips through the gap.
 */
function skinAround(body: BodyData, F: CropFields, arms = 'any'): GarmentMesh {
  const { verts, index, boneNames, paint } = body;
  const neck = body.bones.Neck;
  const dominant = (v: GarmentVert) => boneNames[v.weights.reduce((a, b) => (b[1] > a[1] ? b : a))[0]] ?? '';
  const tris: number[][] = [];
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    if (tri.some((i) => paint(i) === 'hair' || /Head/.test(dominant(verts[i])))) continue;
    const limb = (i: number) => /Arm|Hand|Leg|Foot|Toe/.test(dominant(verts[i]));
    if (arms === 'any' ? tri.some(limb) : tri.every(limb)) continue;
    if (tri.every((i) => verts[i].rest[1] < F.bust.y - 0.12 || verts[i].rest[1] > neck[1] + 0.1)) continue;
    tris.push(tri);
  }
  return { verts, tris };
}

/**
 * The middle of her torso at the band's height, halfway between her front and her back down her middle (F.cx, F.cz): the band's
 * height round her is measured about it, so the band and the straps agree on where its top is.
 */
function middleOf(body: BodyData, F: CropFields, p: CropParams, ground: GarmentMesh) {
  const neck = body.bones.Neck;
  const cx = neck[0];
  const y0 = F.bust.y - p.backUnder;
  const front = rayHit(ground, [cx, y0, neck[2] + 0.6], [0, 0, -1]);
  const back = rayHit(ground, [cx, y0, neck[2] - 0.6], [0, 0, 1]);
  F.cx = cx;
  F.cz = front && back ? (neck[2] + 0.6 - front.t + (neck[2] - 0.6 + back.t)) / 2 : neck[2];
}

/**
 * The band: rings of rays all round her torso find her skin at heights from its bottom edge to its top, wider at her front and a
 * narrow strap round her back. Each ring is then stretched over the hollows (down her spine, between her breasts) as elastic
 * would be, lifted `ease` off her, and each point skinned as her skin under it. Built this way its edges are exactly where they
 * should be, however coarse her body is.
 */
export function buildBand(body: BodyData, F: CropFields, p: CropParams = CROP, ground: GarmentMesh = skinAround(body, F, 'any')): GarmentMesh {
  if (F.cz === undefined) middleOf(body, F, p, ground);
  const { cx, cz } = F;
  // middleOf has set both; untyped, a missing one made every point NaN.
  if (cx === undefined || cz === undefined) throw new TypeError('crop: the middle of her torso was not measured');
  const COLS = 96;
  const ROWS = 8;
  const cast = rayCaster(ground); // a ray for every point of the band
  const grid: { d: V3, y: number, v: GarmentVert | null, rad: number | null }[][] = [];
  for (let r = 0; r <= ROWS; r++) {
    const row: { d: V3, y: number, v: GarmentVert | null, rad: number | null }[] = [];
    for (let c = 0; c < COLS; c++) {
      const a = (c / COLS) * Math.PI * 2; // 0 at her front, round to her left
      const d = [Math.sin(a), 0, Math.cos(a)];
      const at = [cx + d[0] * 0.2, 0, cz + d[2] * 0.2]; // about where her skin is, so the height is read at her side's real x
      const top = F.top(at);
      const under = F.under(at);
      const y = under + ((top - under) * r) / ROWS;
      const hit = cast([cx + d[0] * 0.45, y, cz + d[2] * 0.45], [-d[0], 0, -d[2]]);
      const v = hit ? onSkin(ground, hit) : null;
      row.push({ d, y, v, rad: v ? Math.hypot(v.rest[0] - cx, v.rest[2] - cz) : null });
    }
    // Where a ray found nothing, the nearest point that did stands in.
    for (let c = 0; c < COLS; c++) {
      if (row[c].v) continue;
      for (let k = 1; k < COLS / 2; k++) {
        const o = row[(c + k) % COLS].v ? row[(c + k) % COLS] : row[(c - k + COLS) % COLS].v ? row[(c - k + COLS) % COLS] : null;
        if (o) {
          row[c].v = o.v;
          row[c].rad = o.rad;
          break;
        }
      }
    }
    // Stretched over the hollows as elastic is: out to the ring's convex outline round her, so it bridges the groove down her
    // spine and the dip between her breasts but still hugs her ribs under her bust.
    // A ray that found nothing in the whole ring leaves `rad` null, which counts as 0 (as it did untyped); the band is dropped below.
    const hull = convexHull(row.map((q) => [q.d[0] * (q.rad ?? 0), q.d[2] * (q.rad ?? 0)]));
    for (const q of row) q.rad = Math.max(q.rad ?? 0, hullReach(hull, q.d[0], q.d[2]));
    grid.push(row);
  }
  if (grid.some((row) => row.some((q) => !q.v))) return { verts: [], tris: [] };
  const verts: GarmentVert[] = [];
  const tris: number[][] = [];
  for (const row of grid) {
    for (const q of row) {
      const { v, rad } = q;
      if (!v || rad === null) continue; // never: every ring was checked just above, and the hull gave each a reach
      const rest = [cx + q.d[0] * (rad + p.ease), q.y, cz + q.d[2] * (rad + p.ease)];
      verts.push({ ...v, rest, bind: unskin(v.skin, rest), normal: q.d, edge: 'band' });
    }
  }
  const at = (r: number, c: number) => r * COLS + (c % COLS);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) tris.push([at(r, c), at(r, c + 1), at(r + 1, c)], [at(r, c + 1), at(r + 1, c + 1), at(r + 1, c)]);
  }
  return { verts, tris };
}

/** The convex hull of points in a plane, anticlockwise (Andrew's monotone chain). */
export function convexHull(points: number[][]): number[][] {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const turn = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: number[][] = [];
  for (const q of pts) {
    while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: number[][] = [];
  for (const q of pts.slice().reverse()) {
    while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** How far from the origin, along the direction (dx, dz), a ray meets the edge of a hull round the origin (0 if it doesn't). */
export function hullReach(hull: number[][], dx: number, dz: number): number {
  let best = 0;
  for (let i = 0; i < hull.length; i++) {
    const [ax, az] = hull[i];
    const [bx, bz] = hull[(i + 1) % hull.length];
    const ex = bx - ax;
    const ez = bz - az;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = (ax * ez - az * ex) / den; // along the ray
    const u = (ax * dz - az * dx) / den; // along the edge
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.max(best, t);
  }
  return best;
}

/**
 * The two string straps: for each, rays from all round a line running front to back through her shoulder, `strapAcross` from
 * her middle, find her skin from the band's top at her front, over the shoulder, down to the band's top at her back. The path is
 * evened out, lifted `strapLift` off her, and made a ribbon `strapWidth` either side, each point skinned as her skin under it.
 */
export function buildStraps(body: BodyData, F: CropFields, p: CropParams = CROP, ground: GarmentMesh = skinAround(body, F, 'all')): GarmentMesh[] {
  const neck = body.bones.Neck;
  const out: GarmentMesh[] = [];
  // Either side of her front's middle where the band's top is, not her neck's line: she stands turned a little, so at her bust her
  // middle is about 2.5 cm to her left of it, and the straps sat off to her right (#1143, as the polo's placket did in #1134).
  // At her shoulder and back they are either side of her neck's line, so each runs from one to the other as it goes over.
  const mid = body.middle ? body.middle(F.bust.y + p.top) : neck[0];
  const cast = rayCaster(ground); // hundreds of rays over her shoulders, at the same skin
  for (const side of [-1, 1]) {
    const xAt = (a: number) => neck[0] + (mid - neck[0]) * (1 - smooth01((a + 0.2) / 1.6)) + side * p.strapAcross;
    const x = xAt(Math.PI / 2);
    const centre = [x, neck[1] - 0.08, neck[2]];
    const path: { v: GarmentVert, d: V3 }[] = [];
    for (let a = -1.2; a <= Math.PI + 1.2; a += 0.04) {
      const d = [0, Math.sin(a), Math.cos(a)];
      const from = [xAt(a), centre[1], centre[2]];
      const hit = cast(add(from, scale(d, 0.35)), scale(d, -1));
      if (!hit) continue;
      const v = onSkin(ground, hit);
      // Only skin on the side of her the ray came from: a low ray at her front can slip under her bust, where none of her skin is
      // kept, and hit the inside of her back.
      const back = norm([0, v.rest[1] - centre[1], v.rest[2] - centre[2]]);
      if (back[1] * d[1] + back[2] * d[2] < 0.7) continue;
      if (v.rest[1] < F.top(v.rest) - 0.006) continue; // below the band's top: the band is there
      path.push({ v, d });
    }
    if (path.length < 4) continue;
    // Evened out along the path (her shoulder's faces are few and large), then lifted off her.
    const rest = path.map(({ v }) => v.rest);
    const reach = (q: V3) => Math.hypot(q[1] - centre[1], q[2] - centre[2]);
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 1; i < rest.length - 1; i++) rest[i] = scale(add(add(rest[i - 1], rest[i + 1]), scale(rest[i], 2)), 0.25);
      // Evening out cuts the corner over the curve of her bust and shoulder: never in further than her skin is where it now lies.
      rest.forEach((q, i) => {
        const dir = norm([0, q[1] - centre[1], q[2] - centre[2]]);
        const hit = cast(add([q[0], centre[1], centre[2]], scale(dir, 0.35)), scale(dir, -1));
        if (!hit) return;
        const want = 0.35 - hit.t;
        const has = reach(q);
        if (has < want) rest[i] = [q[0], centre[1] + dir[1] * want, centre[2] + dir[2] * want];
      });
    }
    const ribbon: GarmentMesh = { verts: [], tris: [] };
    path.forEach(({ v, d }, i) => {
      // Lifted along the way her skin faces there (on the slope of her bust, a line from the middle would run along it, not off it).
      const facing = norm(applySkinDir(v.skin, v.normal));
      const at = add(rest[i], scale(facing, p.strapLift));
      for (const w of [-p.strapWidth, p.strapWidth]) {
        const r = [at[0] + w, at[1], at[2]];
        ribbon.verts.push({ ...v, rest: r, bind: unskin(v.skin, r), normal: norm(d), edge: 'strap' });
      }
      if (i > 0) {
        const k = ribbon.verts.length - 4;
        ribbon.tris.push([k, k + 1, k + 2], [k + 1, k + 3, k + 2]);
      }
    });
    out.push(ribbon);
  }
  return out;
}
