// The girls' denim shorts as a garment cut over the body, with the polo (polo.js) tucked in (see docs/decisions/girls.md, "The polo as a
// garment"), and the long bottoms cut the same way to her ankles: jeans, leggings and joggers (bottoms.js, #183). Pure, on her body as
// plain data (garmentMesh.js).
//
// Her hips and thighs, cut level at the waist and square across each thigh, with a waistband and turned-in edges. The polo is
// tucked into them: at the waist both are her own faces pushed straight out along the same normals (the shorts further), so
// the shirt stays inside however she bends. The long ones go on down her shins, as far off her as their `profile` says along the
// leg, and in wellies end tucked in close inside the welly's shaft.

import { weld, subdivide, cut, openEdges, smoothNormals, applySkin, unskinDir, drape, vec } from './garmentMesh.js';

const { sub, add, scale, dot, norm } = vec;
const smooth01 = (t) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export const SHORTS = {
  ease: 0.006, // off her body at the waist (m)
  flare: 0.012, // more by the hem
  legLength: 0.4, // the hem across the thigh, this fraction of the way from hip joint to knee
  band: 0.03, // the waistband's depth
  bandEase: 0.011, // it stands proud of her (and of the shirt tucked into it), so it reads as a band
  bandShade: 0.88,
  hemShade: 0.9, // the leg hems, a turned-up edge
  hemBand: 0.012,
  insideShade: 0.55,
  // The seat: her body's bottom is one flat plate across both sides ending in a shelf above her thighs, so the denim is shaped
  // over two round cheeks instead, filling the hollow under them down to the hem.
  seatMax: 0.07, // never more than this further out than it was
  cheek: [0.09, 0.16, 0.06], // each cheek's half-width, reach up from its fullest, and depth (m); down, it reaches past the hem
  cheekApart: 0.055, // each cheek's middle this far from the seam
  cheekDrop: 0, // their fullest this far below the bottom of her body's flat plate
  hemCup: 0.015, // at the hem the cheeks are as they are this far up, so the hem stands round them
  seatSmoothing: 6, // passes evening out how far each point of the seat is moved, between neighbours
  subdivide: false, // split each of her faces in four (flat), so the seat curves rather than folding at her few corners
  drape: 8, // passes bridging the hollows under her (the model's old shirt hem over her seat and hips), so the denim doesn't step in
};

// The long bottoms (#183). `profile`: how far off her each is, along the leg, as [u, metres] with u 0 at her hip joint, 1 at her knee
// and 2 at her ankle. `hemAbove`: the hem this far above her ankle bone untucked (in trainers; below it, down onto the trainer's collar); tucked into wellies it ends at `tuckAt`
// along her shin (u), drawn in to `tuckEase` from just above the welly's top, hidden inside its shaft.
const LONG = { ...SHORTS, long: true, seatMax: 0.03, hemAbove: -0.02, tuckAt: 1.31, tuckFrom: 1.28, tuckEase: 0.0035, cuff: 0, cuffEase: 0 };

/** Mid-blue denim, a little loose, straight down to the hem. */
export const JEANS = { ...LONG, profile: [[0, 0.006], [0.12, 0.01], [0.6, 0.012], [1, 0.014], [1.4, 0.013], [2, 0.013]] };

/** Close-fitting all the way down; the waistband is elastic, a little proud as the shorts' is so the polo tucks into it. */
export const LEGGINGS = { ...LONG, flare: 0, seatMax: 0.02, hemBand: 0.008, profile: [[0, 0.006], [0.1, 0.0035], [2, 0.003]] };

/** Baggy at the knee and gathered into a ribbed cuff at the ankle. */
export const JOGGERS = { ...LONG, cuff: 0.045, cuffEase: 0.005, hemBand: 0.045, profile: [[0, 0.007], [0.15, 0.014], [0.55, 0.018], [1, 0.025], [1.3, 0.02], [1.7, 0.017], [2, 0.015]] };

/**
 * A boiler suit's legs (#185): roomy drill all the way down, never tucked in, the hem hanging over the tops of her wellies and clear of
 * their shafts, which stand about 2 cm off her shin at the top. Its waist is under the suit's top (polo.js BOILER), whose hem lies over it as the suit's waist seam.
 */
export const BOILER_LEGS = { ...LONG, hemAbove: 0.12, hemBand: 0.02, hemShade: 0.86, seatMax: 0.016, bandShade: 1, bandEase: 0.008, profile: [[0, 0.01], [0.15, 0.018], [0.6, 0.022], [1, 0.027], [1.2, 0.032], [1.6, 0.036], [2, 0.036]] };

/** The cut for each kind of bottoms (bottoms.js BOTTOM_KINDS), and the boiler suit's legs. */
export const BOTTOM_CUTS = { shorts: SHORTS, jeans: JEANS, leggings: LEGGINGS, joggers: JOGGERS, boiler: BOILER_LEGS };

const along = (profile, u) => {
  if (u <= profile[0][0]) return profile[0][1];
  for (let i = 1; i < profile.length; i++) {
    const [u1, e1] = profile[i];
    const [u0, e0] = profile[i - 1];
    if (u <= u1) return e0 + ((e1 - e0) * (u - u0)) / (u1 - u0 || 1);
  }
  return profile[profile.length - 1][1];
};

/**
 * The lines the shorts are cut along (below 0 is inside). `body` as for polo.js's topFields. A long cut (`p.long`) ends at her ankle, or
 * tucked inside her wellies with `tucked`; each leg's `u(v)` is how far down it a point is (0 her hip joint, 1 her knee, 2 her ankle).
 */
export function shortsFields(body, p = SHORTS, { tucked = false } = {}) {
  const { bones, boneNames, waist } = body;
  const waistField = (v) => v.rest[1] - waist; // level as she stands (level in the stored pose dips at her back)
  const leg = (side) => {
    const hip = bones[`${side}UpLeg`];
    const knee = bones[`${side}Leg`];
    const axis = sub(knee, hip);
    const along = norm(axis);
    const at = Math.hypot(...axis) * p.legLength;
    const mine = new RegExp(p.long ? `^${side}(UpLeg|Leg|Foot|ToeBase)$` : `^${side}(UpLeg|Leg)$`);
    const legness = (v) => v.weights.reduce((s, [b, w]) => s + (mine.test(boneNames[b]) ? w : 0), 0);
    const kneeS = Math.hypot(...axis);
    const ankle = bones[`${side}Foot`];
    // Down a long cut's leg the distance is taken along her shin below her knee, which runs off the thigh's line.
    const shinDir = ankle ? norm(sub(ankle, knee)) : along;
    const shin = ankle ? Math.max(0.05, Math.hypot(...sub(ankle, knee))) : kneeS * 0.9;
    const s = (v) => {
      const x = dot(sub(v.rest, hip), along);
      if (!p.long || x <= kneeS) return x;
      return kneeS + Math.max(0, dot(sub(v.rest, knee), shinDir));
    };
    const u = (v) => {
      const x = s(v);
      return x <= kneeS ? x / kneeS : 1 + (x - kneeS) / shin;
    };
    const centre = (k) => (k <= 1 || !ankle ? vec.lerp(hip, knee, k) : vec.lerp(knee, ankle, Math.min(1, k - 1)));
    const hemAt = !p.long ? at : tucked ? kneeS + (p.tuckAt - 1) * shin : kneeS + shin - p.hemAbove;
    return { field: (v) => legness(v) * (s(v) - hemAt) - (1 - legness(v)) * 0.05, legness, s, u, centre, at: hemAt, thigh: kneeS };
  };
  return { waistField, left: leg('Left'), right: leg('Right') };
}

/**
 * Builds the shorts, or with a long cut (JEANS, LEGGINGS, JOGGERS) the long bottoms, `tucked` into her wellies or not. Positions and
 * normals are in the bind frame (root space): skin them with `weights`. Returns { shell, shade, legs }: `legs` is each point's
 * [u (how far down her leg, as shortsFields), facing (its normal's forward part as she stands, 1 the front of her leg, -1 the back),
 * side (1 her left leg, -1 her right), around (radians round her leg, 0 at her outside, wrapping at her inside)], for the cloth's look and the creases at her knee.
 */
export function buildShorts(body, p = SHORTS, { tucked = false } = {}) {
  const { verts, index, boneNames, paint, waist } = body;
  const F = shortsFields(body, p, { tucked });
  const fields = [F.waistField, F.left.field, F.right.field];
  const inside = (v) => fields.every((f) => f(v) <= 0);
  const cloth = new Set(['skin', 'shirt', 'trousers']);
  const bare = /Arm|Hand|Shoulder|Neck|Head|Foot|Toe/;
  const dominant = (v) => boneNames[v.weights.reduce((a, b) => (b[1] > a[1] ? b : a))[0]] ?? '';
  const keepTri = (...tri) =>
    tri.every((i) => cloth.has(paint(i)) && !bare.test(dominant(verts[i]))) && tri.some((i) => inside(verts[i]));

  // Subdivided flat, not rounded: rounded, at her hips, which bend right over when she sits, the new points (their skinning
  // blended) sank into her lap. Flat they stay on her faces, and the seat has enough points to curve smoothly.
  let mesh = weld(verts, index, keepTri);
  if (p.subdivide) mesh = subdivide(mesh, 0);
  mesh = cut(mesh, F.waistField, 'waist');
  mesh = cut(mesh, F.left.field, 'leg');
  mesh = cut(mesh, F.right.field, 'leg');
  mesh = cut(mesh, (v) => F.waistField(v) + p.band, 'band', { keep: 'both' });
  mesh = cut(mesh, (v) => F.left.field(v) + p.hemBand, 'hemBand', { keep: 'both' });
  mesh = cut(mesh, (v) => F.right.field(v) + p.hemBand, 'hemBand', { keep: 'both' });

  const hipY = Math.max(body.bones.LeftUpLeg[1], body.bones.RightUpLeg[1]);
  const legOf = (v) => (F.left.legness(v) > F.right.legness(v) ? F.left : F.right);
  const legEase = (v) => {
    const l = legOf(v);
    const into = smooth01((hipY - v.rest[1]) / 0.05 + 1); // from her hips into her legs
    if (!p.long) return p.ease + p.flare * smooth01(l.s(v) / l.at) * into;
    const u = l.u(v);
    let e = p.ease + (along(p.profile, Math.max(0, u)) - p.ease) * into;
    if (tucked) e += (p.tuckEase - e) * smooth01((u - (p.tuckFrom - 0.08)) / 0.08);
    else if (p.cuff) e += (p.cuffEase - e) * smooth01((l.s(v) - (l.at - p.cuff - 0.02)) / 0.02); // gathered into the cuff
    return e;
  };
  const ease = (v) => {
    const band = smooth01((F.waistField(v) + p.band + 0.004) / 0.006); // a small step out at the band's bottom edge
    const e = legEase(v);
    return Math.max(e, e + (p.bandEase - e) * band);
  };
  for (const v of mesh.verts) {
    v.bind = add(v.bind, scale(v.normal, ease(v)));
    v.rest = applySkin(v.skin, v.bind);
  }
  seat(mesh, body, p, p.long ? hipY - SHORTS.legLength * F.left.thigh : null);
  // Over the lip all round her at the model's old shirt hem (her seat, her hips), not in under it.
  // On a long cut, only down to her knee: below it the drape filled in the tuck into her wellies and the joggers' gathered cuff.
  drape(mesh, body.split ? p.drape * 4 : p.drape, p.long ? (v) => legOf(v).u(v) < 0.8 : undefined);
  const zone = (v) => {
    if (v.edge === 'band' || v.edge === 'hemBand') return v.outside ? (v.edge === 'band' ? 'band' : 'hem') : '';
    if (v.edge === 'waist') return 'band';
    if (v.edge === 'leg') return 'hem';
    if (F.waistField(v) + p.band > 0) return 'band';
    if (!tucked && (F.left.field(v) + p.hemBand > 0 || F.right.field(v) + p.hemBand > 0)) return 'hem';
    return '';
  };
  const shadeOf = { band: p.bandShade, hem: p.hemShade, '': 1 };
  const shade = mesh.verts.map((v) => shadeOf[zone(v)]);

  // Turned-in edges at the waist and the legs.
  const tris = mesh.tris.slice();
  const all = mesh.verts.slice();
  const copies = [new Map(), new Map()];
  const copy = (k, i, depth) => {
    if (!copies[k].has(i)) {
      const v = mesh.verts[i];
      copies[k].set(i, all.length);
      const bind = sub(v.bind, scale(v.normal, depth));
      all.push({ ...v, bind, rest: applySkin(v.skin, bind), apart: true });
      shade.push(depth ? p.insideShade : shade[i]);
    }
    return copies[k].get(i);
  };
  for (const [a, b] of openEdges(mesh)) {
    const A = mesh.verts[a];
    const B = mesh.verts[b];
    if (!['waist', 'leg'].includes(A.edge) || A.edge !== B.edge) continue;
    const [oa, ob, ia, ib] = [copy(0, a, 0), copy(0, b, 0), copy(1, a, ease(A) - 0.001), copy(1, b, ease(B) - 0.001)];
    tris.push([ob, oa, ia], [ob, ia, ib]);
  }
  const shell = { verts: all, tris };
  shell.normals = smoothNormals(shell);
  // Where each point is on her leg, and which way it faces as she stands: its normal carried through its skin.
  const legs = all.map((v, i) => {
    const n = shell.normals[i] ?? v.normal;
    const m = v.skin;
    const z = m[8] * n[0] + m[9] * n[1] + m[10] * n[2];
    const len = Math.hypot(m[0] * n[0] + m[1] * n[1] + m[2] * n[2], m[4] * n[0] + m[5] * n[1] + m[6] * n[2], z) || 1;
    const l = legOf(v);
    const u = Math.max(0, l.u(v));
    const c = l.centre(u);
    // Round her leg from the front, its seam (where it wraps from pi to -pi) turned to the inside of her leg, where it is least seen.
    const side = v.rest[0] > (body.bones.Hips?.[0] ?? 0) ? 1 : -1;
    const turned = Math.atan2(v.rest[0] - c[0], v.rest[2] - c[2]) - (side * Math.PI) / 2;
    return [u, z / len, side, Math.atan2(Math.sin(turned), Math.cos(turned))];
  });
  return { shell, shade, legs };
}

/**
 * Below the fullest part of her bottom the shorts fall nearly straight to the hem rather than following her in under it. Worked
 * out as she stands (her back is -z) and carried back to the stored pose through each point's skin.
 */
function seat(mesh, body, p, floor = null) {
  const hips = body.bones.Hips;
  if (!hips) return;
  const x0 = hips[0];
  const behind = (v) => v.rest[2] < hips[2];
  // Where her bottom is fullest: the furthest-back point of the shorts near her middle, and its height.
  let full = null;
  let hemY = Infinity;
  for (const v of mesh.verts) {
    if (!behind(v) || Math.abs(v.rest[0] - x0) > 0.14) continue;
    hemY = Math.max(floor ?? -Infinity, Math.min(hemY, v.rest[1])); // a long cut: where the shorts' hem would be
    if (v.rest[1] < hips[1] + 0.03 && (!full || v.rest[2] < full[2])) full = v.rest;
  }
  if (!full) return;
  // Her body's plate is flat from its top down to the shelf under it: the bottom of that, where she should be fullest.
  let low = full[1];
  for (const v of mesh.verts) {
    if (behind(v) && Math.abs(v.rest[0] - x0) < 0.12 && v.rest[2] < full[2] + 0.012) low = Math.min(low, v.rest[1]);
  }
  // Two round cheeks, either side of the seam, reaching back as far as she does at her fullest and a little lower, so the cloth
  // fills the hollow under her bottom down to the hem and curves into it rather than ending in a ledge.
  const [rx, ryUp, rz] = p.cheek;
  const cy = low - p.cheekDrop;
  const ryDown = Math.max(0.04, cy - hemY + p.hemCup * 2);
  const zc = full[2] + rz;
  const cheekZ = (x, y) => {
    let best = Infinity;
    for (const side of [-1, 1]) {
      const ex = (x - (x0 + side * p.cheekApart)) / rx;
      const ey = (y - cy) / (y > cy ? ryUp : ryDown);
      const e = ex * ex + ey * ey;
      if (e < 1) best = Math.min(best, zc - rz * Math.sqrt(1 - e));
    }
    return best;
  };
  const move = new Map(); // vertex -> how far back it goes
  for (const v of mesh.verts) {
    const r = v.rest;
    if (!behind(v)) continue;
    // A long cut falls from her bottom and back onto her thighs below where the shorts' hem would be.
    const fall = floor == null ? 1 : smooth01((r[1] - (hemY - 0.2)) / 0.2);
    if (!fall) continue;
    const want = cheekZ(r[0], Math.max(r[1], hemY + p.hemCup));
    if (!(want < r[2])) continue;
    // Never pulled in, only out; faded in below the waistband, and round towards her sides.
    const round = smooth01((hips[2] - r[2]) / 0.05);
    const band = smooth01((hips[1] + 0.06 - r[1]) / 0.06);
    move.set(v, -Math.min(p.seatMax, r[2] - want) * round * band * fall);
  }
  // Evened out between neighbours, so it blends into the rest instead of ending in a step.
  const index = new Map(mesh.verts.map((v, i) => [v, i]));
  const near = mesh.verts.map(() => new Set());
  for (const t of mesh.tris) for (const a of t) for (const b of t) if (a !== b) near[a].add(b);
  for (let pass = 0; pass < p.seatSmoothing; pass++) {
    const next = new Map();
    mesh.verts.forEach((v, i) => {
      if (v.rest[2] >= hips[2]) return;
      const ns = [...near[i]];
      if (!ns.length) return;
      const avg = ns.reduce((sum, j) => sum + (move.get(mesh.verts[j]) ?? 0), 0) / ns.length;
      next.set(v, 0.5 * (move.get(v) ?? 0) + 0.5 * avg);
    });
    for (const [v, dz] of next) move.set(v, dz);
  }
  for (const [v, dz] of move) {
    if (!dz || index.get(v) === undefined) continue;
    v.bind = add(v.bind, unskinDir(v.skin, [0, 0, dz]));
    v.rest = applySkin(v.skin, v.bind);
  }
}
