// The girls' denim shorts as a garment cut over the body, with the polo (polo.js) tucked in (see docs/decisions/girls.md, "The polo as a
// garment"), and the long bottoms cut the same way to her ankles: jeans, leggings and joggers (bottoms.js, #183). Pure, on her body as
// plain data (garmentMesh.js).
//
// Her hips and thighs, cut level at the waist and square across each thigh, with a waistband and turned-in edges. The polo is
// tucked into them: at the waist both are her own faces pushed straight out along the same normals (the shorts further), so
// the shirt stays inside however she bends. The long ones go on down her shins, as far off her as their `profile` says along the
// leg, and in wellies end tucked in close inside the welly's shaft.

import { weld, subdivide, cut, openEdges, smoothNormals, applySkin, unskinDir, drape, vec, type BodyData, type GarmentMesh, type GarmentVert, type V3 } from './garmentMesh.ts';
import { bustOf, type Bust } from './crop.ts';

const { sub, add, scale, dot, norm } = vec;
const smooth01 = (t: number) => {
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

type ShortsShape = typeof SHORTS;

/** The shorts' cut: to the thigh, no bib. */
export interface ShortsCut extends ShortsShape { long?: undefined, bib?: undefined, seamShade?: number }

/** A long cut, to her ankle (see LONG below). */
export interface LongCut extends ShortsShape {
  long: true, hemAbove: number, tuckAt: number, tuckFrom: number, tuckEase: number, cuff: number, cuffEase: number, profile: number[][],
  bib?: undefined, seamShade?: number,
}

/** A dungarees' bib (see DUNGAREES). */
export interface BibCut { top: number, half: number, hem: number, ease: number, front: number }

/** Each hip's opening on a pair of dungarees. */
export interface OpeningCut { depth: number, gap: number, forward: number }

/** The long cut with a bib and the openings at each hip. */
export interface DungareesCut extends Omit<LongCut, 'bib'> { bib: BibCut, opening: OpeningCut }

export type BottomCut = ShortsCut | LongCut | DungareesCut;

/** Her body as the bottoms are cut from it: the top of her shorts as she stands, and whether her faces were split (smoothBody.ts). */
export type ShortsBody = BodyData & { waist: number, split?: unknown };

/** Down one leg (see shortsFields). */
export interface LegFields {
  field(v: GarmentVert): number;
  legness(v: GarmentVert): number;
  s(v: GarmentVert): number;
  u(v: GarmentVert): number;
  centre(k: number): V3;
  at: number;
  thigh: number;
}

/** A bib's lines (see bibFields). */
export interface BibFields {
  bib: { top: number, x0: number, half: number, zc: number, bust: Bust | null };
  bibField(v: GarmentVert): number;
  topField(v: GarmentVert): number;
  seam(v: GarmentVert): number;
  inOpening(v: GarmentVert, side: number): boolean;
  notch(v: GarmentVert): number;
  open(side: number): boolean;
}

/** The lines the bottoms are cut along, and a bib's when there is one. */
export type ShortsFields = { waistField(v: GarmentVert): number, topField(v: GarmentVert): number, left: LegFields, right: LegFields }
  & Partial<Omit<BibFields, 'topField'>>;

/** The lines with a bib's. */
export type BibbedFields = ShortsFields & BibFields;

/** What buildShorts makes (see it). */
export interface BuiltShorts<F extends ShortsFields = ShortsFields> {
  shell: GarmentMesh & { normals: V3[] };
  shade: number[];
  legs: number[][];
  fields: F;
  /** The triangles among its `shell`'s that only close the line at its waistband's foot: no part of the way its cloth faces. */
  seam: number[][];
}

/** The lines with a bib's, as shortsFields made them for a cut with a bib. */
function bibbed(F: ShortsFields): BibbedFields {
  const { bib, bibField, seam, inOpening, notch, open } = F;
  // Never: shortsFields adds every one of them for a cut with a bib.
  if (!bib || !bibField || !seam || !inOpening || !notch || !open) throw new TypeError('shorts: a bib cut without its lines');
  return { ...F, bib, bibField, seam, inOpening, notch, open };
}

// The long bottoms (#183). `profile`: how far off her each is, along the leg, as [u, metres] with u 0 at her hip joint, 1 at her knee
// and 2 at her ankle. `hemAbove`: the hem this far above her ankle bone untucked (in trainers; below it, down onto the trainer's collar); tucked into wellies it ends at `tuckAt`
// along her shin (u), drawn in to `tuckEase` from just above the welly's top, hidden inside its shaft.
const LONG: Omit<LongCut, 'profile'> = { ...SHORTS, long: true, seatMax: 0.03, hemAbove: -0.02, tuckAt: 1.31, tuckFrom: 1.28, tuckEase: 0.0035, cuff: 0, cuffEase: 0 };

/** Mid-blue denim, a little loose, straight down to the hem. */
export const JEANS: LongCut = { ...LONG, profile: [[0, 0.006], [0.12, 0.01], [0.6, 0.012], [1, 0.014], [1.4, 0.013], [2, 0.013]] };

/** Close-fitting all the way down; the waistband is elastic, a little proud as the shorts' is so the polo tucks into it. */
export const LEGGINGS: LongCut = { ...LONG, flare: 0, seatMax: 0.02, hemBand: 0.008, profile: [[0, 0.006], [0.1, 0.0035], [2, 0.003]] };

/** Baggy at the knee and gathered into a ribbed cuff at the ankle. */
export const JOGGERS: LongCut = { ...LONG, cuff: 0.045, cuffEase: 0.005, hemBand: 0.045, profile: [[0, 0.007], [0.15, 0.014], [0.55, 0.018], [1, 0.025], [1.3, 0.02], [1.7, 0.017], [2, 0.015]] };

/**
 * A boiler suit's legs (#185): roomy drill all the way down, never tucked in, the hem hanging over the tops of her wellies and clear of
 * their shafts, which stand about 2 cm off her shin at the top. Its waist is under the suit's top (polo.js BOILER), whose hem lies over it as the suit's waist seam.
 */
export const BOILER_LEGS: LongCut = { ...LONG, hemAbove: 0.12, hemBand: 0.02, hemShade: 0.86, seatMax: 0.016, bandShade: 1, bandEase: 0.008, profile: [[0, 0.01], [0.15, 0.018], [0.6, 0.022], [1, 0.027], [1.2, 0.032], [1.6, 0.036], [2, 0.036]] };

/**
 * Bib and brace dungarees (#870): the jeans' legs and seat, a little looser, tucked into her wellies, with a square bib cut from her body
 * up to the middle of her chest, standing outside the top under it (outfit.js stands it clear of that top), and an opening at each hip
 * buttoned twice, the upper one sometimes undone so it gapes. Its straps, clasps, buttons and pockets are laid on it (dungarees.js).
 */
export const DUNGAREES: DungareesCut = {
  ...JEANS,
  // As close as the jeans at her hips and seat, where a jumper's or a wax jacket's hem lies over them (looser, they came out under it),
  // looser down her thighs and at her knees.
  profile: [[0, 0.006], [0.12, 0.01], [0.3, 0.012], [0.6, 0.017], [1, 0.019], [1.4, 0.015], [2, 0.014]],
  bib: {
    top: 0.045, // its top edge this far above the fullest part of her bust, as she stands (m): the middle of her chest
    half: 0.105, // half its width, either side of her front's middle: wider, its corners were in the crease by her armpit, which her arms raised move
    hem: 0.012, // its hemmed edge, turned in and stitched
    ease: 0.007, // off her covered body, before it is stood clear of her top
    front: 0.07, // and only her front: no further back than this in front of her hip joints (m)
  },
  opening: {
    depth: 0.1, // each hip's opening runs this far down from the top of the waistband
    gap: 0.022, // undone, it gapes this far either side of the seam at the waistband, closing to nothing at its foot
    forward: 0.012, // the seam this far forward of her hip joint's depth
  },
};

/** The cut for each kind of bottoms (bottoms.js BOTTOM_KINDS), the boiler suit's legs and the dungarees. */
export const BOTTOM_CUTS: Record<string, BottomCut> = { shorts: SHORTS, jeans: JEANS, leggings: LEGGINGS, joggers: JOGGERS, boiler: BOILER_LEGS, dungarees: DUNGAREES };

const along = (profile: number[][], u: number) => {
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
export function shortsFields(body: ShortsBody, p: BottomCut = SHORTS, { tucked = false, sideOpen = 0 }: { tucked?: boolean, sideOpen?: number } = {}): ShortsFields {
  const { bones, boneNames, waist } = body;
  const waistField = (v: GarmentVert) => v.rest[1] - waist; // level as she stands (level in the stored pose dips at her back)
  const leg = (side: string): LegFields => {
    const hip = bones[`${side}UpLeg`];
    const knee = bones[`${side}Leg`];
    const axis = sub(knee, hip);
    const along = norm(axis);
    const at = Math.hypot(...axis) * p.legLength;
    const mine = new RegExp(p.long ? `^${side}(UpLeg|Leg|Foot|ToeBase)$` : `^${side}(UpLeg|Leg)$`);
    const legness = (v: GarmentVert) => v.weights.reduce((s, [b, w]) => s + (mine.test(boneNames[b]) ? w : 0), 0);
    const kneeS = Math.hypot(...axis);
    const ankle = bones[`${side}Foot`];
    // Down a long cut's leg the distance is taken along her shin below her knee, which runs off the thigh's line.
    const shinDir = ankle ? norm(sub(ankle, knee)) : along;
    const shin = ankle ? Math.max(0.05, Math.hypot(...sub(ankle, knee))) : kneeS * 0.9;
    const s = (v: GarmentVert) => {
      const x = dot(sub(v.rest, hip), along);
      if (!p.long || x <= kneeS) return x;
      return kneeS + Math.max(0, dot(sub(v.rest, knee), shinDir));
    };
    const u = (v: GarmentVert) => {
      const x = s(v);
      return x <= kneeS ? x / kneeS : 1 + (x - kneeS) / shin;
    };
    const centre = (k: number) => (k <= 1 || !ankle ? vec.lerp(hip, knee, k) : vec.lerp(knee, ankle, Math.min(1, k - 1)));
    const hemAt = !p.long ? at : tucked ? kneeS + (p.tuckAt - 1) * shin : kneeS + shin - p.hemAbove;
    return { field: (v: GarmentVert) => legness(v) * (s(v) - hemAt) - (1 - legness(v)) * 0.05, legness, s, u, centre, at: hemAt, thigh: kneeS };
  };
  const F: ShortsFields = { waistField, topField: waistField, left: leg('Left'), right: leg('Right') };
  if (p.bib) Object.assign(F, bibFields(body, p, F, { sideOpen }));
  return F;
}

/**
 * A bib's lines (#870): `bibField` below 0 on the bib (a square on her front from her waist to `bib.top` above her bust's fullest,
 * `bib.half` either side of her front's middle), `topField` the dungarees' top edge (her waist, or the bib's edge, whichever is higher),
 * scaled so its hem line is `bib.hem` in from the bib's edge where the waistband's is `band` down from her waist. Each hip's opening:
 * `seam(v, side)` how far forward of the seam a point is (side 1 her left), `inOpening(v, side)` whether it is on that opening's height and
 * side, and `notch` above 0 in the gap of each one undone (`sideOpen`: 0 none, 1 her left, 2 both).
 */
function bibFields(body: ShortsBody, p: DungareesCut, F: Pick<ShortsFields, 'waistField'>, { sideOpen = 0 }: { sideOpen?: number } = {}): BibFields {
  const { bones, waist } = body;
  const bust = bustOf(body);
  const hips = bones.Hips ?? bones.Spine;
  const neck = bones.Neck;
  const top = (bust ? bust.y : neck[1] - 0.2) + p.bib.top;
  const x0 = body.middle ? body.middle(top) : neck[0];
  const zc = hips[2];
  const k = p.band / p.bib.hem;
  // Only her front: further round, under her bust the bib wrapped round the side of her ribs and stood off them as a flap.
  const zFront = zc + p.bib.front;
  const bibField = (v: GarmentVert) => Math.max(v.rest[1] - top, Math.abs(v.rest[0] - x0) - p.bib.half, zFront - v.rest[2]);
  const topField = (v: GarmentVert) => Math.min(F.waistField(v), k * bibField(v));
  const o = p.opening;
  const seam = (v: GarmentVert) => v.rest[2] - (hips[2] + o.forward);
  const inOpening = (v: GarmentVert, side: number) => side * (v.rest[0] - hips[0]) > 0.06 && v.rest[1] > waist - o.depth - 0.03;
  // Undone, a V from the waistband's top down to the opening's foot.
  const gap = (y: number) => o.gap * smooth01((y - (waist - o.depth)) / o.depth);
  const open = (side: number) => sideOpen === 2 || (sideOpen === 1 && side === 1);
  const notch = (v: GarmentVert) => {
    let f = -1;
    for (const side of [1, -1]) if (open(side) && inOpening(v, side)) f = Math.max(f, gap(v.rest[1]) - Math.abs(seam(v)));
    return f;
  };
  return { bib: { top, x0, half: p.bib.half, zc, bust }, bibField, topField, seam, inOpening, notch, open };
}

/**
 * Builds the shorts, or with a long cut (JEANS, LEGGINGS, JOGGERS) the long bottoms, `tucked` into her wellies or not. Positions and
 * normals are in the bind frame (root space): skin them with `weights`. Returns { shell, shade, legs }: `legs` is each point's
 * [u (how far down her leg, as shortsFields), facing (its normal's forward part as she stands, 1 the front of her leg, -1 the back),
 * side (1 her left leg, -1 her right), around (radians round her leg, 0 at her outside, wrapping at her inside)], for the cloth's look and the creases at her knee.
 */
/** Options for buildShorts: tucked into her wellies, which hip openings are undone, and what stands them clear of her top. */
export interface ShortsOpts { tucked?: boolean, sideOpen?: number, clear?: ((mesh: GarmentMesh) => void) | null }

export function buildShorts(body: ShortsBody, p: DungareesCut, opts?: ShortsOpts): BuiltShorts<BibbedFields>;
export function buildShorts(body: ShortsBody, p?: BottomCut, opts?: ShortsOpts): BuiltShorts;
export function buildShorts(body: ShortsBody, p: BottomCut = SHORTS, { tucked = false, sideOpen = 0, clear = null }: ShortsOpts = {}): BuiltShorts {
  const { verts, index, boneNames, paint, waist } = body;
  const F = shortsFields(body, p, { tucked, sideOpen });
  // A cut with a bib, and its lines: shortsFields adds them for one.
  const dung = p.bib ? { cut: p, F: bibbed(F) } : null;
  const fields = [F.topField, F.left.field, F.right.field];
  const inside = (v: GarmentVert) => fields.every((f) => f(v) <= 0);
  const cloth = new Set<string | undefined>(['skin', 'shirt', 'trousers']);
  const bare = /Arm|Hand|Shoulder|Neck|Head|Foot|Toe/;
  const dominant = (v: GarmentVert) => boneNames[v.weights.reduce((a, b) => (b[1] > a[1] ? b : a))[0]] ?? '';
  const keepTri = (...tri: number[]) =>
    tri.every((i) => cloth.has(paint(i)) && !bare.test(dominant(verts[i]))) && tri.some((i) => inside(verts[i]));
  // Down each hip's opening (dungarees, #870), from the waistband's top to its foot.
  const opening = (v: GarmentVert) => !!dung && (dung.F.inOpening(v, 1) || dung.F.inOpening(v, -1)) && v.rest[1] > waist - dung.cut.opening.depth;

  // Subdivided flat, not rounded: rounded, at her hips, which bend right over when she sits, the new points (their skinning
  // blended) sank into her lap. Flat they stay on her faces, and the seat has enough points to curve smoothly.
  let mesh = weld(verts, index, keepTri);
  if (p.subdivide) mesh = subdivide(mesh, 0);
  if (dung) mesh = bibLines(mesh, dung.F, dung.cut, body);
  mesh = cut(mesh, F.topField, 'waist');
  if (dung) mesh = cut(mesh, dung.F.notch, 'side');
  mesh = cut(mesh, F.left.field, 'leg');
  mesh = cut(mesh, F.right.field, 'leg');
  mesh = cut(mesh, (v) => F.waistField(v) + p.band, 'band', { keep: 'both' });
  if (dung) {
    const { bibField, seam } = dung.F;
    // The bib's hemmed edge, and a strip down each hip's opening where its front laps over its back.
    const k = p.band / dung.cut.bib.hem;
    mesh = cut(mesh, (v) => (F.waistField(v) > 0 ? k * bibField(v) + p.band : -1), 'bibHem', { keep: 'both' });
    mesh = cut(mesh, (v) => (opening(v) ? Math.abs(seam(v)) - SEAM_STRIP : 1), 'seamStrip', { keep: 'both' });
    // A cut through a point already on a line drawn in leaves a triangle with no area: nothing to draw, and no way it faces.
    const cutMesh = mesh;
    mesh.tris = mesh.tris.filter((t) => {
      const [a, b, c] = t.map((i) => cutMesh.verts[i].rest);
      const n = vec.cross(sub(b, a), sub(c, a));
      return Math.hypot(...n) > 1e-10;
    });
  }
  mesh = cut(mesh, (v) => F.left.field(v) + p.hemBand, 'hemBand', { keep: 'both' });
  mesh = cut(mesh, (v) => F.right.field(v) + p.hemBand, 'hemBand', { keep: 'both' });

  // The two sides of the line at the waistband's foot, whose copies of each point on it part a little as each is shaped (`bandSeam`).
  const seams = new Map<V3, number[]>();
  mesh.verts.forEach((v, i) => {
    if (v.edge === 'band') seams.set(v.bind, [...(seams.get(v.bind) ?? []), i]);
  });

  const hipY = Math.max(body.bones.LeftUpLeg[1], body.bones.RightUpLeg[1]);
  const legOf = (v: GarmentVert) => (F.left.legness(v) > F.right.legness(v) ? F.left : F.right);
  const legEase = (v: GarmentVert) => {
    const l = legOf(v);
    const into = smooth01((hipY - v.rest[1]) / 0.05 + 1); // from her hips into her legs
    if (!p.long) return p.ease + p.flare * smooth01(l.s(v) / l.at) * into;
    const u = l.u(v);
    let e = p.ease + (along(p.profile, Math.max(0, u)) - p.ease) * into;
    if (tucked) e += (p.tuckEase - e) * smooth01((u - (p.tuckFrom - 0.08)) / 0.08);
    else if (p.cuff) e += (p.cuffEase - e) * smooth01((l.s(v) - (l.at - p.cuff - 0.02)) / 0.02); // gathered into the cuff
    return e;
  };
  const ease = (v: GarmentVert) => {
    const band = smooth01((F.waistField(v) + p.band + 0.004) / 0.006); // a small step out at the band's bottom edge
    const e = legEase(v);
    const out = Math.max(e, e + (p.bandEase - e) * band);
    if (!p.bib) return out;
    // A bib stands off her evenly above the waistband (it is stood clear of her top after), not proud as a band.
    return out + (p.bib.ease - out) * smooth01((F.waistField(v) - 0.002) / 0.01);
  };
  for (const v of mesh.verts) {
    v.bind = add(v.bind, scale(v.normal, ease(v)));
    v.rest = applySkin(v.skin, v.bind);
  }
  seat(mesh, body, p, p.long ? hipY - SHORTS.legLength * F.left.thigh : null);
  // Over the lip all round her at the model's old shirt hem (her seat, her hips), not in under it.
  // On a long cut, only down to her knee: below it the drape filled in the tuck into her wellies and the joggers' gathered cuff.
  drape(mesh, body.split ? p.drape * 4 : p.drape, p.long ? (v) => legOf(v).u(v) < 0.8 : undefined);
  // Stood clear of what is under it (a bib over her top, outfit.js): before its edges are turned in, so they turn in from where it is.
  clear?.(mesh);
  const zone = (v: GarmentVert) => {
    if (dung && F.waistField(v) > 0.001) {
      // The bib: its hemmed edge a shade darker all round.
      if (v.edge === 'waist') return 'band';
      if (v.edge === 'bibHem') return v.outside ? 'band' : '';
      return (p.band / dung.cut.bib.hem) * dung.F.bibField(v) + p.band > 0 ? 'band' : '';
    }
    if (v.edge === 'seamStrip') return v.outside ? '' : 'seam';
    if (dung && opening(v) && Math.abs(dung.F.seam(v)) < SEAM_STRIP) return 'seam';
    if (v.edge === 'side') return 'seam';
    if (v.edge === 'band' || v.edge === 'hemBand') return v.outside ? (v.edge === 'band' ? 'band' : 'hem') : '';
    if (v.edge === 'waist') return 'band';
    if (v.edge === 'leg') return 'hem';
    if (F.waistField(v) + p.band > 0) return 'band';
    if (!tucked && (F.left.field(v) + p.hemBand > 0 || F.right.field(v) + p.hemBand > 0)) return 'hem';
    return '';
  };
  const shadeOf: Record<string, number> = { band: p.bandShade, hem: p.hemShade, seam: p.seamShade ?? 0.7, '': 1 };
  const shade = mesh.verts.map((v) => shadeOf[zone(v)]);

  // Turned-in edges at the waist and the legs.
  const tris = mesh.tris.slice();
  const all = mesh.verts.slice();
  const copies = [new Map<number, number>(), new Map<number, number>()];
  const turnedIn = mesh;
  const copy = (k: number, i: number, depth: number) => {
    let at = copies[k].get(i);
    if (at === undefined) {
      const v = turnedIn.verts[i];
      at = all.length;
      copies[k].set(i, at);
      const bind = sub(v.bind, scale(v.normal, depth));
      all.push({ ...v, bind, rest: applySkin(v.skin, bind), apart: true });
      shade.push(depth ? p.insideShade : shade[i]);
    }
    return at;
  };
  for (const [a, b] of openEdges(mesh)) {
    const A = mesh.verts[a];
    const B = mesh.verts[b];
    if (!['waist', 'leg', 'side'].includes(A.edge ?? '') || A.edge !== B.edge) continue;
    const [oa, ob, ia, ib] = [copy(0, a, 0), copy(0, b, 0), copy(1, a, ease(A) - 0.001), copy(1, b, ease(B) - 0.001)];
    tris.push([ob, oa, ia], [ob, ia, ib]);
  }
  const shell: GarmentMesh & { normals: V3[] } = { verts: all, tris, normals: [] };
  shell.normals = smoothNormals(shell);
  const seam = bandSeam(mesh, [...seams.values()]);
  shell.tris.push(...seam);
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
  return { shell, shade, legs, fields: F, seam };
}

/**
 * Closes the crack along the foot of the waistband (#1562): the seat is evened out on either side of that line by itself, so across her back the two sides stood up to
 * 1.6 mm apart, and squatting, her top showed through as a hairline. Its triangles join the two where they parted, between points already there, so nothing moves.
 */
function bandSeam(mesh: GarmentMesh, seams: readonly number[][]): number[][] {
  const across = new Map(seams.filter((s) => s.length === 2).flatMap(([a, b]) => [[a, b], [b, a]] as const));
  const apart = (i: number, j: number): boolean => Math.hypot(...sub(mesh.verts[i].bind, mesh.verts[j].bind)) > 1e-5;
  return openEdges(mesh).flatMap(([a, b]) => {
    const [c, d] = [across.get(a), across.get(b)];
    if (c === undefined || d === undefined || mesh.verts[a].outside || mesh.verts[b].outside) return [];
    return apart(a, c) || apart(b, d) ? [[b, a, d], [a, c, d]] : [];
  });
}

const SEAM_STRIP = 0.0025; // half the width of the dark lap down each hip's opening (m)

/**
 * Lines drawn into her body before a bib is cut out of it (#870), so its corners come out square and an undone opening's V has points
 * to follow, however large her triangles: the bib's top and sides, and down each opening its seam and rings across it.
 */
function bibLines(mesh: GarmentMesh, F: BibbedFields, p: DungareesCut, body: ShortsBody): GarmentMesh {
  const { top, x0, half } = F.bib;
  let m = cut(mesh, (v) => v.rest[1] - top, 'bibLine', { keep: 'split' });
  m = cut(m, (v) => Math.abs(v.rest[0] - x0) - half, 'bibLine', { keep: 'split' });
  if (F.open(1) || F.open(-1)) {
    m = cut(m, (v) => (F.inOpening(v, 1) || F.inOpening(v, -1) ? F.seam(v) : 1), 'seamLine', { keep: 'split' });
    for (let y = body.waist - 0.012; y > body.waist - p.opening.depth; y -= 0.012) m = cut(m, (v) => v.rest[1] - y, 'ring', { keep: 'split' });
  }
  // Only lines drawn in, not edges: nothing else may take them for one.
  for (const v of m.verts) if (v.edge === 'bibLine' || v.edge === 'seamLine' || v.edge === 'ring') delete v.edge;
  return m;
}

/**
 * Below the fullest part of her bottom the shorts fall nearly straight to the hem rather than following her in under it. Worked
 * out as she stands (her back is -z) and carried back to the stored pose through each point's skin.
 */
function seat(mesh: GarmentMesh, body: ShortsBody, p: BottomCut, floor: number | null = null): void {
  const hips = body.bones.Hips;
  if (!hips) return;
  const x0 = hips[0];
  const behind = (v: GarmentVert) => v.rest[2] < hips[2];
  // Where her bottom is fullest: the furthest-back point of the shorts near her middle, and its height.
  let full: V3 | null = null;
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
  const cheekZ = (x: number, y: number) => {
    let best = Infinity;
    for (const side of [-1, 1]) {
      const ex = (x - (x0 + side * p.cheekApart)) / rx;
      const ey = (y - cy) / (y > cy ? ryUp : ryDown);
      const e = ex * ex + ey * ey;
      if (e < 1) best = Math.min(best, zc - rz * Math.sqrt(1 - e));
    }
    return best;
  };
  const move = new Map<GarmentVert, number>(); // vertex -> how far back it goes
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
  const near = mesh.verts.map(() => new Set<number>());
  for (const t of mesh.tris) for (const a of t) for (const b of t) if (a !== b) near[a].add(b);
  for (let pass = 0; pass < p.seatSmoothing; pass++) {
    const next = new Map<GarmentVert, number>();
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
