// The farm's gate posts and gate leaves, by kind (#1415): one maker for each, so no place builds its own copy (the rule of two, .claude/rules/looks.md).
// Each kind is the post or leaf its first place built, unchanged: its sizes, its parts and its ironwork.
//
//   posts   precast    a chamfered concrete post with a weathered cap and trodden earth at its foot (the Old Pit's lane gate)
//           stone      a squared post with a wider cap on a plank footing, in rubble stone (the yard's gates at the Home Ground rail)
//           timber     the same in timber (the yard's gates at the hay field's hedge)
//           gritstone  an octagonal gritstone shaft with a collar and a domed top, hinge pins or a catch on its inner face (Top Field's old gateposts)
//           bridle     a plain timber post with an iron cap (the Moor's bridle gates)
//           square     a plain square post, its sizes and any cap given (the farm's own field gates, the bypass and moor gates, the village's road end)
//           capped     a timber hedge-gate post with an iron cap (the neighbour's two field gates on the lane, Back Lane's gateway)
//           pier       a stone pier sunk below the ground with a wider cap (the neighbour's yard gateway and garden gate)
//   leaves  five-bar   a timber field gate, top bar, four rails, stiles, a brace, strap hinges and a latch (the neighbour's, the lanes', the village's)
//           field      the farm's own five-bar gate in plain timber, five bars, two stiles, a mid stile and a brace (the south gate, the pit's farm gate)
//           yard       a galvanised steel gate in tube, seven rails, two stiles and a brace (the yard's gates, the Old Pit's lane gate)
//           (a five-bar or field leaf that shuts to a post takes a spring latch, `latch`, and its post the catch it shuts into, `gateCatchPieces`)
//           garden     a pale garden gate, waist high: round-topped pales on two rails and a brace (the small farmhouse's and the lane houses' front gardens)
//           steel      the farm's own steel gate, the yard's rails with its brace from the hinge's foot and strap hinges (the bypass and moor gates)
//
// A post or leaf is a list of pieces, `{ role, geo }` in its own frame (a post's axis at x = z = 0 with the ground at y = 0; a leaf's hinge end at
// its origin), each `role` naming the material it takes from the place's own (`mats[role]`). `addPieces` puts them into a `Parts` (parts.ts) or a
// merging bag, placed and turned; `gatePost` and `gateLeaf` make them a group of meshes instead.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldBox } from '../outbuildingProps.ts';
import { silveredTimberMaterial, timberTexture } from './timber.ts';
import type { Random } from '../../core/saveData.ts';
import { Parts } from '../parts.ts';
import { HINGE_OFF, LATCH_GAP } from '../gates.ts';
import { boltGeometry } from './fixings.ts';
import { sampleMaterial, sampleMesh, sampleRandom, type Kit } from './catalogue.ts';

/** A piece of a post or leaf: its geometry in its own frame, the role naming the material it takes, and a name for the mesh where it has one. */
export interface GatePiece { role: string; geo: THREE.BufferGeometry; name?: string }

/** The materials a post or leaf's pieces take, by role. */
export type GateMaterials = Partial<Record<string, THREE.Material>>;

/** A post's cap: its width and height, where it sits (a square post's) and its texture's tile (a pier's). */
export interface PostCap { w: number; h: number; y?: number; tile?: number }

/** A post's sizes, by kind: its width, height, depth in the ground and middle, its texture's tile, its cap, and a gritstone post's side. */
export interface GatePostOpts { w?: number; h?: number; sink?: number; mid?: number; tile?: number | null; cap?: number | PostCap | null; side?: number }

/** A leaf's options: the way a steel one runs (`dir`), and the side its spring latch's handle is on (`latch`, 1 or -1; none left out). */
export interface LeafOpts { dir?: number; latch?: number }

/** Anything pieces can be put into: a `Parts` or a merging bag. */
export interface PieceTarget { add(material: THREE.Material, geo: THREE.BufferGeometry): unknown }

/** The leaves that take a spring latch, and how far each one's face stands from its middle where the latch is bolted on, m. */
const LATCH_FACE: Partial<Record<string, number>> = { 'five-bar': 0.045, field: 0.035, garden: 0.018 };
/** Where such a leaf's two strap hinges lie, on a bar each, and its stile's and its bars' half thickness under them, m. */
const HINGES: Partial<Record<string, { up: readonly number[], stile: number, bar: number }>> = {
  'five-bar': { up: [0.22, 0.94], stile: 0.045, bar: 0.03 }, field: { up: [0.22, 1.16], stile: 0.035, bar: 0.025 }, garden: { up: [0.2, 0.7], stile: 0.0225, bar: 0.018 }, // (its stiles are 0.018: the strap round one is clear of the strap along the rail, #1077)
};
const LATCH_Y = 0.95; // m up the leaf: its bolt, and the catch on the post
const GARDEN_LATCH_Y = 0.6; // and up a garden gate's
const latchUp = (kind: string): number => (kind === 'garden' ? GARDEN_LATCH_Y : LATCH_Y);
const BOLT_OUT = 0.01; // m the bolt's nose stands out past the leaf's end, inside `LATCH_GAP` (gates.ts) so it swings by the post
const BOLT_OFF = 0.014; // m the bolt's middle stands off the leaf's face

export const GATE_POST_KINDS = ['precast', 'stone', 'timber', 'gritstone', 'bridle', 'square', 'capped', 'pier'];
export const GATE_LEAF_KINDS = ['five-bar', 'field', 'yard', 'steel', 'garden'];

const TAU = Math.PI * 2;
const piece = (role: string, geo: THREE.BufferGeometry, name?: string): GatePiece => (name ? { role, geo, name } : { role, geo });
const refuse = (what: string, kind: string, kinds: readonly string[]): never => {
  throw new Error(`no ${what} of kind "${kind}": the kinds are ${kinds.join(', ')}`);
};

/** A square post `w` across with its four arrises chamfered `c`, standing from y = 0 to `h`, its texture in metres over `tile`. */
export function chamferedPostGeometry(w: number, h: number, c = 0.025, tile = 0.5): THREE.ExtrudeGeometry {
  const s = w / 2;
  const pts = [[-s + c, -s], [s - c, -s], [s, -s + c], [s, s - c], [s - c, s], [-s + c, s], [-s, s - c], [-s, -s + c]];
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: h, bevelEnabled: false, steps: 1 });
  geo.rotateX(-Math.PI / 2); // the extrusion's length, along +z, stands up the post
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, (1 - uv.getY(i)) / tile); // three.js runs a side's picture down from a metre along it, which put the foot's damp in a band part-way up (#1570)
  return geo;
}

/** A tapering round bar from `a` to `b` (Vector3s), radius `r0` to `r1`, its texture in metres along it and round it. */
function bar(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, radial = 6): THREE.CylinderGeometry {
  const d = new THREE.Vector3().subVectors(b, a);
  const geo = new THREE.CylinderGeometry(r1, r0, d.length(), radial, 1);
  const uv = geo.getAttribute('uv');
  const round = Math.max(0.3, Math.PI * (r0 + r1));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, uv.getY(i) * d.length());
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  return geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** The precast post: `h` out of the ground and `sink` into it, one tile of its texture up the post from the ground (its seam once, the green at its foot). Roles concrete, earth. */
function precastPost({ w = 0.3, h = 1.8, sink = 0.45 }: GatePostOpts = {}): GatePiece[] {
  const shaft = chamferedPostGeometry(w, h + sink, 0.025, h + sink).translate(0, -sink, 0);
  const [at, uv] = [shaft.getAttribute('position'), shaft.getAttribute('uv')];
  for (let i = 0; i < uv.count; i++) uv.setY(i, at.getY(i) / h); // from the ground, as the damp is strongest there and not at the buried end
  return [
    piece('concrete', shaft),
    piece('concrete', new THREE.ConeGeometry(w * 0.72, 0.06, 4, 1).rotateY(Math.PI / 4).translate(0, h + 0.028, 0)), // the cap, weathered to shed the wet
    piece('earth', new THREE.CylinderGeometry(w * 0.9, w * 1.25, 0.08, 10).translate(0, 0.005, 0)),
  ];
}

/** The yard's post, stone or timber by its material: a cap wider than the post to throw the wet off, and a plank footing for its foot out of the mud. Roles post, footing. */
function squaredPost({ w = 0.34, h = 1.75, sink = 0.4, cap = 0.42 }: { w?: number, h?: number, sink?: number, cap?: number } = {}): GatePiece[] {
  return [
    piece('post', worldBox(w, h + sink, w, 1).translate(0, (h - sink) / 2, 0)),
    piece('post', worldBox(cap, 0.07, cap, 1).translate(0, h + 0.025, 0)),
    piece('footing', worldBox(0.9, 0.05, 0.9, 1).translate(0, 0.002, 0)),
  ];
}

/** The old gritstone gatepost's half-width, axis to flat face, and its shaft's height out of the ground. */
export const GRITSTONE_POST = { half: 0.17, shaft: 1.62 };

/**
 * The gritstone gatepost, set a quarter-metre into the ground, with iron on its inner face (`side` +1 where the gate swung to the other post): the hinge
 * post has two pins and a strap's stub rusted through where the gate was taken off, the other a catch and the dark slot where a rail once went in.
 * Roles stone, iron, mortise.
 */
function gritstonePost({ side = 1 }: GatePostOpts = {}): GatePiece[] {
  const { half, shaft } = GRITSTONE_POST;
  const r = half / Math.cos(Math.PI / 8);
  const shaftGeo = new THREE.CylinderGeometry(r, r, shaft + 0.25, 8, 1);
  shaftGeo.rotateY(Math.PI / 8);
  const uv = shaftGeo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.1, uv.getY(i)); // one tile up its height, so the damp band at the foot is not repeated halfway up
  const dome = new THREE.SphereGeometry(r * 1.05, 8, 3, 0, TAU, 0, Math.PI / 2).rotateY(Math.PI / 8);
  dome.scale(1, 0.75, 1);
  const out = [
    piece('stone', shaftGeo.translate(0, (shaft - 0.25) / 2, 0), 'postShaft'),
    piece('stone', new THREE.CylinderGeometry(r * 1.22, r * 1.22, 0.08, 8, 1).rotateY(Math.PI / 8).translate(0, shaft + 0.04, 0), 'postCollar'),
    piece('stone', dome.translate(0, shaft + 0.08, 0), 'postDome'),
  ];
  const face = half * side;
  if (side > 0) {
    const pins: THREE.BufferGeometry[] = [];
    for (const y of [0.42, 1.38]) {
      pins.push(bar(new THREE.Vector3(face - 0.01, y, 0), new THREE.Vector3(face + 0.17, y, 0), 0.02, 0.016));
      pins.push(new THREE.SphereGeometry(0.026, 8, 6).translate(face + 0.17, y, 0));
      pins.push(new THREE.TorusGeometry(0.045, 0.009, 6, 12).translate(face + 0.1, y - 0.07, 0));
    }
    out.push(piece('iron', mergeGeometries(pins), 'hinges'));
    out.push(piece('iron', worldBox(0.34, 0.035, 0.07, 0.4).translate(face + 0.15, 1.41, 0), 'hingeStrap'));
  } else {
    const catchParts = [worldBox(0.09, 0.16, 0.07, 0.3).translate(face - 0.035, 1.12, 0), bar(new THREE.Vector3(face, 1.12, 0), new THREE.Vector3(face - 0.15, 1.12, 0), 0.016, 0.014)];
    out.push(piece('iron', mergeGeometries(catchParts), 'catch'));
    // Standing 9 mm proud of the face, so it is not on its plane.
    out.push(piece('mortise', worldBox(0.02, 0.11, 0.045, 0.2).translate(face - 0.001, 0.7, 0), 'mortise'));
  }
  return out;
}

/** The bridle gate's timber post, 1.5 m with its foot 5 cm in the ground, and its iron cap. Roles post, cap. */
function bridlePost(): GatePiece[] {
  return [piece('post', new THREE.BoxGeometry(0.16, 1.5, 0.16).translate(0, 0.7, 0)), piece('cap', new THREE.BoxGeometry(0.2, 0.05, 0.2).translate(0, 1.47, 0))];
}

/**
 * A plain square post `w` across and `h` long, its middle `mid` m up, and a cap (`cap`: { w, h, y }) or none. A box with its texture laid in metres over
 * `tile` (worldBox), or a plain box where `tile` is null. Roles post, cap.
 */
function squarePost(
  { w = 0.24, h = 1.9, mid = 0.75, tile = null, cap = null }: { w?: number, h?: number, mid?: number, tile?: number | null, cap?: PostCap | null } = {},
): GatePiece[] {
  const box = (bw: number, bh: number): THREE.BufferGeometry => (tile ? worldBox(bw, bh, bw, tile) : new THREE.BoxGeometry(bw, bh, bw));
  const out = [piece('post', box(w, h).translate(0, mid, 0))];
  if (cap) out.push(piece('cap', box(cap.w, cap.h).translate(0, cap.y ?? NaN, 0)));
  return out;
}

/** A stone pier `w` across standing `h` out of the ground and `sink` into it, its cap (`cap`: { w, h }) sitting on its top. Textures in metres over `tile` and `cap.tile`. Roles post, cap. */
function pierPost(
  { w = 0.8, h = 2, sink = 0.45, tile = 2, cap = { w: 0.95, h: 0.12, tile: 1 } }: { w?: number, h?: number, sink?: number, tile?: number, cap?: PostCap } = {},
): GatePiece[] {
  return [
    piece('post', worldBox(w, h + sink, w, tile).translate(0, (h - sink) / 2, 0)),
    piece('cap', worldBox(cap.w, cap.h, cap.w, cap.tile ?? 1).translate(0, h + cap.h / 2, 0)),
  ];
}

/** A gate post of `kind` (GATE_POST_KINDS) as pieces in its own frame. `opts` are the kind's sizes, or a gritstone post's `side`. */
export function gatePostPieces(kind: string, opts: GatePostOpts = {}): GatePiece[] {
  // A cap is a size on the yard's posts and a box on the others.
  const { cap, tile, ...sizes } = opts;
  const capSize = typeof cap === 'number' ? cap : undefined;
  const capBox = typeof cap === 'number' ? undefined : cap;
  if (kind === 'precast') return precastPost(opts);
  if (kind === 'stone' || kind === 'timber') return squaredPost({ ...sizes, cap: capSize });
  if (kind === 'gritstone') return gritstonePost(opts);
  if (kind === 'bridle') return bridlePost();
  if (kind === 'square') return squarePost({ ...sizes, tile, cap: capBox });
  if (kind === 'capped') return squarePost({ mid: 0.7, cap: { w: 0.3, h: 0.06, y: 1.68 }, ...sizes, ...('tile' in opts ? { tile } : {}), ...('cap' in opts ? { cap: capBox } : {}) }); // a metal cap, so the post's end is not bare
  if (kind === 'pier') return pierPost({ ...sizes, tile: tile ?? undefined, cap: capBox ?? undefined });
  return refuse('gate post', kind, GATE_POST_KINDS);
}

/** A five-bar timber leaf `len` long and 1.2 m high along z: the stiles run down past the bottom rail, the brace up from the hinge end's foot to the latch end's top (in compression, holding the latch end up). Roles wood, iron. */
function fiveBarLeaf(len: number): GatePiece[] {
  const out: GatePiece[] = [];
  for (const [y, h] of [[0.22, 0.09], [0.46, 0.09], [0.7, 0.09], [0.94, 0.09], [1.2, 0.11]]) out.push(piece('wood', worldBox(0.06, h, len, 1).translate(0, y, len / 2)));
  for (const z of [0.06, len - 0.06]) out.push(piece('wood', worldBox(0.09, 1.34, 0.11, 1).translate(0, 0.65, z)));
  out.push(piece('wood', worldBox(0.05, 0.09, Math.hypot(len - 0.2, 0.9), 1).rotateX(-Math.atan2(0.9, len - 0.2)).translate(0, 0.7, len / 2)));
  for (const y of [0.3, 1.0]) out.push(piece('iron', new THREE.BoxGeometry(0.1, 0.05, 0.6).translate(0, y, 0.31))); // 1 cm in from the bars' ends, so the two don't share a plane
  out.push(piece('iron', new THREE.BoxGeometry(0.1, 0.08, 0.16).translate(0, 0.95, len - 0.1))); // the latch plate
  return out;
}

/** A five-bar leaf's pieces with the timber's grain run along its rails and its brace, not across them: u and v swapped on each one's two broad faces (a box's first eight corners). */
function grainAlongRails(pieces: GatePiece[]): GatePiece[] {
  for (const { role, geo } of pieces) {
    geo.computeBoundingBox();
    const box = geo.boundingBox, uv = geo.getAttribute('uv');
    if (role !== 'wood' || !box || box.max.z - box.min.z <= box.max.y - box.min.y) continue;
    for (let i = 0; i < Math.min(8, uv.count); i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  }
  return pieces;
}

/** A steel leaf in tube `len` long along local +x from its hinge, 1.2 m high: seven rails with a heavier top one, two stiles and a brace. Role steel. */
function yardLeaf(len: number): GatePiece[] {
  const out: GatePiece[] = [];
  const tube = (l: number, r: number, x: number, y: number, rz = 0): void => {
    const geo = new THREE.CylinderGeometry(r, r, l, 8);
    if (rz) geo.rotateZ(rz);
    out.push(piece('steel', geo.translate(x, y, 0)));
  };
  for (const y of [0.12, 0.26, 0.41, 0.57, 0.75, 0.95, 1.18]) tube(len, y === 1.18 ? 0.03 : 0.018, len / 2, y, Math.PI / 2);
  tube(1.12, 0.025, 0.03, 0.65);
  tube(1.12, 0.022, len - 0.03, 0.65);
  tube(Math.hypot(len * 0.55, 1.03), 0.018, len * 0.275, 0.66, -Math.atan2(len * 0.55, 1.03));
  return out;
}

/** The farm's own five-bar leaf `len` long along +x from its hinge: five bars, a stile at each end and one in the middle, and a brace. Role wood. */
function fieldLeaf(len: number): GatePiece[] {
  const out: GatePiece[] = [];
  const box = (bw: number, bh: number, bd: number, x: number, y: number, rz = 0): void => {
    const lying = bw > bh;
    const geo = lying ? worldBox(bh, bw, bd, 0.5, 1.7) : worldBox(bw, bh, bd, 0.5, 1.7); // the timber's grain runs up its texture, so a bar is a stile laid down
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + out.length * 0.37, uv.getY(i) + out.length * 0.61); // no two bars from one part of the wood
    geo.rotateZ((lying ? Math.PI / 2 : 0) + rz);
    out.push(piece('wood', geo.translate(x, y, 0)));
  };
  for (let i = 0; i < 5; i++) box(len, 0.09, 0.05, len / 2, 0.22 + i * 0.235);
  box(0.12, 1.2, 0.07, 0.06, 0.68);
  box(0.12, 1.2, 0.07, len - 0.06, 0.68);
  box(0.09, 1.0, 0.06, len * 0.5, 0.68); // each its own depth, so no two faces share a plane and flicker where they cross (#1490)
  box(Math.hypot(len - 0.2, 0.94), 0.09, 0.04, len / 2, 0.68, Math.atan2(0.94, len - 0.2));
  return out;
}

/** The farm's own steel leaf `len` long from its hinge along x, the way `dir` points (+1 or -1): the yard leaf's rails and stiles, a brace up from the hinge's foot, and two strap hinges round its post. Role steel. */
function steelLeaf(len: number, { dir = 1 }: { dir?: number } = {}): GatePiece[] {
  const out: GatePiece[] = [];
  const along = (d: number): number => dir * d;
  const tube = (l: number, r: number, x0: number, y0: number, x1: number, y1: number): void => {
    const geo = new THREE.CylinderGeometry(r, r, l, 8).rotateZ(Math.atan2(x0 - x1, y1 - y0));
    out.push(piece('steel', geo.translate((x0 + x1) / 2, (y0 + y1) / 2, 0)));
  };
  const rails = [0.12, 0.26, 0.41, 0.57, 0.75, 0.95, 1.18];
  for (const ry of rails) tube(len, ry === rails[rails.length - 1] ? 0.03 : 0.018, along(0), ry, along(len), ry); // a heavier top rail
  tube(1.12, 0.025, along(0.03), 0.1, along(0.03), 1.2); // the hinge stile
  tube(1.12, 0.022, along(len - 0.03), 0.1, along(len - 0.03), 1.2); // the closing stile
  tube(Math.hypot(len * 0.55, 1.05), 0.018, along(0.05), 0.14, along(len * 0.55), 1.17); // the brace
  for (const hy of [0.26, 1.1]) out.push(piece('steel', new THREE.BoxGeometry(0.12, 0.05, 0.08).translate(along(-0.02), hy, 0)));
  return out;
}

/**
 * A garden gate's leaf `len` long along +x from its hinge and about 0.9 m high (#1513): a frame of two rails between two stiles with a brace up from the hinge's foot, and
 * on its +z side the pales, their tops rounded over and each a touch its own height. Role wood.
 */
function gardenLeaf(len: number): GatePiece[] {
  const out: GatePiece[] = [];
  const board = (geo: THREE.BufferGeometry): void => {
    const uv = geo.getAttribute('uv'); // the grain runs up its texture; no two boards from one part of the wood
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + out.length * 0.37, uv.getY(i) + out.length * 0.61);
    out.push(piece('wood', geo));
  };
  const lying = (l: number, h: number, d: number): THREE.BufferGeometry => worldBox(h, l, d, 0.5, 1.7).rotateZ(Math.PI / 2);
  for (const x of [0.035, len - 0.035]) board(worldBox(0.07, 0.8, 0.036, 0.5, 1.7).translate(x, 0.46, 0));
  for (const y of [0.2, 0.7]) board(lying(len - 0.13, 0.08, 0.029).translate(len / 2, y, 0)); // (3.5 mm inside the stiles' faces: level to 3 mm, they flickered)
  board(lying(Math.hypot(len - 0.16, 0.42), 0.07, 0.02).rotateZ(Math.atan2(0.42, len - 0.16)).translate(len / 2, 0.45, 0));
  const n = Math.max(3, Math.round(len / 0.135));
  const [w, t] = [0.075, 0.018];
  for (let k = 0; k < n; k++) {
    const top = 0.86 + 0.045 * Math.sin((Math.PI * (k + 0.5)) / n); // a slight bow along the top, highest in the middle
    const shape = new THREE.Shape().moveTo(-w / 2, 0.07).lineTo(w / 2, 0.07).lineTo(w / 2, top - w / 2);
    for (let i = 1; i <= 5; i++) shape.lineTo(Math.cos((i / 5) * Math.PI) * (w / 2), top - w / 2 + Math.sin((i / 5) * Math.PI) * (w / 2));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.5, uv.getY(i) / 1.7);
    board(geo.translate(0.0385 + ((len - 0.077) * k) / (n - 1), 0, 0.017)); // a millimetre into the stiles' faces
  }
  return out;
}

/** A garden gate's latch on its closing stile (#1513), on the side `side` of the leaf: a plate, a bar through a keeper with its nose past the leaf's end, and a ring to lift it by. Role iron. */
function gardenLatch(len: number, side: number): THREE.BufferGeometry[] {
  const face = LATCH_FACE.garden ?? 0;
  const y = GARDEN_LATCH_Y;
  const u = len - 0.035;
  return [
    plate(0.05, 0.14, 0.008, u, y, side * face), plate(0.15 + BOLT_OUT, 0.02, 0.012, len + (BOLT_OUT - 0.15) / 2, y, side * (face + BOLT_OFF)),
    plate(0.01, 0.045, 0.026, len - 0.014, y, side * (face + 0.012)), plate(0.01, 0.045, 0.022, len - 0.12, y, side * (face + 0.002)),
    new THREE.TorusGeometry(0.026, 0.005, 6, 14).translate(u, y - 0.036, side * (face + BOLT_OFF + 0.012)),
    boltHead(u, y + 0.052, side * (face + 0.002)), boltHead(u, y - 0.058, side * (face + 0.002)),
  ];
}

/** A box `l` along the leaf, `h` high and `d` through, its middle at (u, y, w). */
const plate = (l: number, h: number, d: number, u: number, y: number, w: number): THREE.BufferGeometry => new THREE.BoxGeometry(l, h, d).translate(u, y, w);
/** A coach bolt's head (kits/fixings.ts) standing on the face at `w` through the leaf's thickness, out the way it faces. */
function boltHead(u: number, y: number, w: number): THREE.BufferGeometry {
  const geo = boltGeometry({ size: 0.023, kind: 'dome', washer: false }).rotateX((Math.sign(w) * Math.PI) / 2).translate(u, y, w);
  return geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2)); // as the boxes it is merged with have
}

/** Ironwork worked out along +x, its handle's side at `side` z, as one piece in its leaf's frame: a five-bar leaf lies along z, so it is turned to. */
function ironwork(kind: string, geos: THREE.BufferGeometry[], name: string): GatePiece {
  const geo = mergeGeometries(geos);
  return piece('iron', kind === 'five-bar' ? geo.rotateY(-Math.PI / 2) : geo, name);
}
/** `side` along the leaf's own thickness (a five-bar leaf's x, a field leaf's z) as the z it is worked out at before the turn. */
const sideOf = (kind: string, side: number): number => (kind === 'five-bar' ? -side : side);

/** A latched leaf's strap hinges, each round its stile and along a bar, with the eye that drops over its hook's pin at the hinge line. */
function straps(kind: string): THREE.BufferGeometry[] {
  const h = HINGES[kind];
  if (!h) return refuse('latched leaf', kind, Object.keys(HINGES));
  return h.up.flatMap((y) => [
    new THREE.CylinderGeometry(0.024, 0.024, 0.055, 10).translate(0, y, 0),
    plate(0.131, 0.045, 2 * (h.stile + 0.006), 0.0615, y, 0),
    plate(0.5, 0.04, 2 * (h.bar + 0.007), 0.37, y, 0),
    new THREE.CylinderGeometry(0.019, 0.019, 2 * (h.bar + 0.003), 10).rotateX(Math.PI / 2).translate(0.62, y, 0), // its rounded end
    ...[-1, 1].flatMap((side) => [boltHead(0.095, y, side * (h.stile + 0.002)), ...[0.3, 0.55].map((u) => boltHead(u, y, side * (h.bar + 0.005)))]), // coach bolts right through, the stile's sunk so it turns clear of the post
  ]);
}

/** The strap hinges on their own, for a leaf held shut another way than by a latch (her chained and tied gates, landDressing.ts). Role iron. */
export const gateStrapPieces = (kind: string): GatePiece[] => [ironwork(kind, straps(kind), 'straps')];

/** The two hooks a latched leaf of `kind` hangs on (#1492), its hinge line at the origin and `off` m from its hinge post's face: a pin up through each strap's eye, and its arm out of a plate on the post under it. Role iron. */
export function gateHookPieces(kind: string, off: number): GatePiece[] {
  const h = HINGES[kind];
  if (!h) return refuse('latched leaf', kind, Object.keys(HINGES));
  return [ironwork(kind, h.up.flatMap((y) => [
    new THREE.CylinderGeometry(0.013, 0.013, 0.13, 8).translate(0, y - 0.01, 0), plate(off + 0.03, 0.026, 0.03, -off / 2, y - 0.046, 0),
    plate(0.012, 0.1, 0.06, -off - 0.0025, y - 0.078, 0), // its plate let into the post, 3.5 mm proud so the swung leaf turns clear of it
  ]), 'hooks')];
}

/**
 * A spring latch on a leaf's closing stile (#1492), and its strap hinges: a backplate, a flat bolt through two keepers with its nose out past the leaf's end, and the 0.6 m
 * spring bar that draws it, its foot bolted down and its grip standing over the top rail, where you reach it from the saddle. Role iron.
 */
function springLatch(kind: string, len: number, side: number): GatePiece {
  if (kind === 'garden') return ironwork(kind, [...straps(kind), ...gardenLatch(len, side)], 'latch');
  const face = LATCH_FACE[kind];
  if (face === undefined) return refuse('latched leaf', kind, Object.keys(LATCH_FACE));
  const s = sideOf(kind, side);
  const u = len - 0.06; // up the middle of the stile
  const geos = [
    ...straps(kind),
    plate(0.052, 0.36, 0.012, u, 0.96, s * face), // half let into the stile, so the two share no plane
    plate(0.114 + BOLT_OUT, 0.026, 0.014, len + (BOLT_OUT - 0.114) / 2, LATCH_Y, s * (face + BOLT_OFF)),
    plate(0.012, 0.05, 0.03, len - 0.1, LATCH_Y, s * (face + 0.015)),
    plate(0.012, 0.05, 0.03, len - 0.022, LATCH_Y, s * (face + 0.015)),
    plate(0.034, 0.05, 0.028, u, 0.815, s * (face + 0.014)), // the bar's foot
    new THREE.BoxGeometry(0.028, 0.62, 0.007).rotateX(s * 0.0435).translate(u, 1.11, s * (face + 0.0415)), // leaning out a little to its grip
    new THREE.CylinderGeometry(0.008, 0.008, 0.036, 8).rotateX(Math.PI / 2).translate(u, LATCH_Y, s * (face + 0.028)), // the pin through the bar and the bolt
    new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8).rotateZ(Math.PI / 2).translate(u - 0.02, 1.42, s * (face + 0.055)), // the grip, clear of a post's cap
    boltHead(u, 1.1, s * (face + 0.004)), boltHead(u, 0.875, s * (face + 0.004)),
  ];
  return ironwork(kind, geos, 'latch');
}

/**
 * The catch a leaf of `kind`'s latch shuts into, on a post `post` m from its middle to its face (#1492), in the post's frame with the leaf coming to it from
 * the leaf's own hinge end: a strike plate on the post's inner face with a round lip either side of the bolt's nose, strapped round the post's corner and bolted to the
 * face on `side`, the latch's side. Hung at the leaf's own height. Role iron.
 */
export function gateCatchPieces(kind: string, { post = 0.12, side = 1 }: { post?: number, side?: number } = {}): GatePiece[] {
  const face = LATCH_FACE[kind];
  if (face === undefined) return refuse('latched leaf', kind, Object.keys(LATCH_FACE));
  const s = sideOf(kind, side);
  const bolt = face + BOLT_OFF;
  const from = bolt - 0.05, to = post - 0.004;
  const up = latchUp(kind);
  return [ironwork(kind, [
    plate(0.012, 0.16, to - from, 0.002 - post, up, (s * (from + to)) / 2), // 4 mm proud of the post's inner face
    plate(0.13, 0.05, 0.012, 0.0565 - post, up, s * post), // and a strap from it round its corner
    ...[-1, 1].map((d) => new THREE.CylinderGeometry(0.009, 0.009, 0.07, 10).translate(-post - 0.004, up, s * (bolt + d * 0.018))),
    boltHead(0.03 - post, up, s * (post + 0.004)), boltHead(0.095 - post, up, s * (post + 0.004)),
  ], 'catch')];
}

/** A gate leaf of `kind` (GATE_LEAF_KINDS), `len` m long from its hinge, as pieces: a five-bar leaf lies along z, the others along x (a steel one the way `opts.dir` points). `opts.latch` puts a spring latch on a five-bar or field leaf's closing stile and strap hinges on its other, its handle on the + or - side of the leaf's thickness (1 or -1). */
export function gateLeafPieces(kind: string, len: number, opts: LeafOpts = {}): GatePiece[] {
  if (opts.latch) {
    const wood = gateLeafPieces(kind, len, { ...opts, latch: 0 }).filter((p) => p.role !== 'iron'); // its ironwork in place of the plain leaf's
    return [...wood, springLatch(kind, len, opts.latch)];
  }
  if (kind === 'five-bar') return grainAlongRails(fiveBarLeaf(len)); // every one, latched or not (#2109)
  if (kind === 'field') return fieldLeaf(len);
  if (kind === 'yard') return yardLeaf(len);
  if (kind === 'steel') return steelLeaf(len, opts);
  if (kind === 'garden') return gardenLeaf(len);
  return refuse('gate leaf', kind, GATE_LEAF_KINDS);
}

/** Puts `pieces` into `target` (a `Parts` or a bag: anything with `add(material, geo)`), each in `mats[role]`, turned `yaw` about y and set at (x, y, z). */
export function addPieces<T extends PieceTarget>(target: T, mats: GateMaterials, pieces: readonly GatePiece[], x = 0, y = 0, z = 0, yaw = 0): T {
  for (const p of pieces) {
    const material = mats[p.role];
    if (!material) throw new Error(`no material for a ${p.role}`);
    if (yaw) p.geo.rotateY(yaw);
    target.add(material, p.geo.translate(x, y, z));
  }
  return target;
}

/** `pieces` as a group of meshes, one a piece, each in `mats[role]` and named for its piece where it has a name. */
function piecesGroup(pieces: readonly GatePiece[], mats: GateMaterials, name?: string): THREE.Group {
  const g = new THREE.Group();
  if (name) g.name = name;
  for (const p of pieces) {
    const material = mats[p.role];
    if (!material) throw new Error(`no material for a ${p.role}`);
    const m = new THREE.Mesh(p.geo, material);
    if (p.name) m.name = p.name;
    g.add(m);
  }
  return g;
}

/** A gate post of `kind` as a group of meshes in `mats` (by role), standing at the group's origin. */
export const gatePost = (kind: string, mats: GateMaterials, opts: GatePostOpts = {}): THREE.Group => piecesGroup(gatePostPieces(kind, opts), mats, 'gatepost');

/** A gate leaf of `kind`, `len` m, as a group of meshes in `mats` (by role), its hinge end at the group's origin. */
export const gateLeaf = (kind: string, len: number, mats: GateMaterials, opts: LeafOpts = {}): THREE.Group => piecesGroup(gateLeafPieces(kind, len, opts), mats);

/**
 * A bridle gate, 1.4 m between its iron-capped timber posts, swung shut and latched: a five-bar leaf between them, hung at local -z and latched at +z. Its length along local z,
 * on ground that rises `fall` m for each metre along it: the posts stand plumb, each on its own ground, and the leaf is hung to the slope, its stiles plumb and its rails along it.
 */
export function buildBridleGate(random: Random, fall = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = 'bridleGate';
  const wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [92, 74, 54]), roughness: 0.95 });
  wood.name = 'bridleTimber'; // for whoever hangs rails on its post
  const iron = new THREE.MeshStandardMaterial({ color: 0x24282a, metalness: 0.6, roughness: 0.5 });
  const w = 1.4;
  for (const sz of [-1, 1]) {
    const post = gatePost('bridle', { post: wood, cap: iron });
    post.position.set(0, fall * sz * (w / 2 + 0.08), sz * (w / 2 + 0.08));
    g.add(post);
  }
  const off = HINGE_OFF, hinge = -w / 2 + off;
  const leaf = addPieces(new Parts(), { wood, iron }, gateLeafPieces('five-bar', w / 2 - LATCH_GAP - hinge, { latch: 1 }), 0, 0, hinge);
  addPieces(leaf, { iron }, gateHookPieces('five-bar', off), 0, 0, hinge);
  addPieces(leaf, { iron }, gateCatchPieces('five-bar', { post: 0.08, side: 1 }), 0, 0, w / 2 + 0.08);
  const hung = leaf.build();
  if (fall) hung.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, fall)); });
  g.add(hung);
  return g;
}

/** Every role a gate's pieces can ask for, in the plain grey, so a sample needs no materials of its own. */
const sampleGateMaterials = (): GateMaterials => {
  const mats: GateMaterials = {};
  for (const role of ['cap', 'concrete', 'earth', 'footing', 'iron', 'mortise', 'post', 'steel', 'stone', 'wood']) mats[role] = sampleMaterial();
  return mats;
};

/** What the gates kit holds (#1895, catalogue.ts). */
/** A point `t` (0 to 1) of the way round something `long` by `deep` m, lying a little slack round it, centred on (x, y, z). */
export function slackRound(t: number, x: number, y: number, z: number, long: number, deep: number): THREE.Vector3 {
  const a = t * Math.PI * 2;
  const corner = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.8; // squarer than round: it lies on the timber's faces
  return new THREE.Vector3(x + Math.cos(a) * (long / 2) * corner, y - 0.02 * Math.cos(a), z + Math.sin(a) * (deep / 2) * corner);
}

/** Baler twine wound twice round something, with its two ends left hanging from the knot. */
export function twineTie(parts: Parts, mat: THREE.Material, x: number, y: number, z: number, long: number, deep: number): void {
  const tube = (pts: THREE.Vector3[], closed: boolean): void => {
    parts.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), closed ? 32 : 6, 0.005, 5, closed));
  };
  for (const up of [0, 0.022]) tube(Array.from({ length: 16 }, (_, i) => slackRound(i / 16, x, y + up + 0.008 * Math.sin(i * 1.3 + up * 90), z, long, deep)), true);
  const knot = slackRound(0.29, x, y + 0.011, z, long + 0.01, deep + 0.01);
  parts.add(mat, new THREE.SphereGeometry(0.014, 7, 5).translate(knot.x, knot.y, knot.z));
  for (const s of [-1, 1]) tube([knot, knot.clone().add(new THREE.Vector3(s * 0.03, -0.06, 0.012)), knot.clone().add(new THREE.Vector3(s * 0.04, -0.15, 0.004))], false);
}

export const KIT: Kit = {
  name: 'Gates',
  about: 'Gate posts and gate leaves by kind, the bridle gate, and the twine that ties one open',
  helpers: {
    slackRound: 'gives a point of the way round something square, a little slack: the line a chain or twine lies on',
  },
  pieces: [
    {
      name: 'twineTie', about: 'Baler twine wound twice round a gate\'s stile and its stake, its ends hanging from the knot', takes: 'parts, material, x, y, z, how long and deep what it goes round is',
      sample: (): THREE.Object3D => {
        const parts = new Parts();
        twineTie(parts, sampleMaterial(), 0, 0.3, 0, 0.25, 0.14);
        return parts.build();
      },
    },
    {
      name: 'gatePostPieces', about: 'A gate post as pieces for `addPieces`, standing at its origin', takes: 'kind, { w, h, sink, mid, tile, cap, side }', kinds: GATE_POST_KINDS,
      sample: (kind = 'precast') => gatePost(kind, sampleGateMaterials()),
    },
    {
      name: 'gateLeafPieces', about: 'A gate leaf as pieces for `addPieces`, its hinge end at the origin and running along +x', takes: 'kind, len, { dir, latch }', kinds: GATE_LEAF_KINDS,
      sample: (kind = 'five-bar') => gateLeaf(kind, 3.0, sampleGateMaterials()),
    },
    {
      name: 'gateStrapPieces', about: 'A leaf\'s two strap hinges, bolted through, for one held shut without a latch (a latched leaf has its own), as pieces for `addPieces`', takes: 'the leaf\'s kind',
      kinds: Object.keys(HINGES), sample: (kind = 'five-bar') => addPieces(new Parts(), sampleGateMaterials(), gateStrapPieces(kind)).build(),
    },
    {
      name: 'gateHookPieces', about: 'The two hooks out of a hinge post that a latched leaf\'s straps hang on, as pieces for `addPieces`', takes: 'the leaf\'s kind, how far its hinge line is off the post',
      kinds: Object.keys(HINGES), sample: (kind = 'five-bar') => addPieces(new Parts(), sampleGateMaterials(), gateHookPieces(kind, 0.055)).build(),
    },
    {
      name: 'gateCatchPieces', about: 'The catch on a shutting post that a latched leaf\'s bolt shuts into, wrapped round the post\'s corner, as pieces for `addPieces`', takes: 'the leaf\'s kind, { post, side }',
      kinds: Object.keys(LATCH_FACE),
      sample: (kind = 'five-bar'): THREE.Object3D => {
        // The end of a leaf shut on it: a metre of gate, run along x, and the post.
        const mats: GateMaterials = { wood: silveredTimberMaterial('leaf'), post: silveredTimberMaterial('post'), iron: sampleMaterial() };
        const turn = kind === 'five-bar' ? Math.PI / 2 : 0, side = turn ? -1 : 1; // its latch to the front
        const parts = addPieces(new Parts(), mats, gateLeafPieces(kind, 1, { latch: side }), 0, 0, 0, turn);
        addPieces(parts, mats, gatePostPieces('square'), 1 + LATCH_GAP + 0.12);
        return addPieces(parts, mats, gateCatchPieces(kind, { side }), 1 + LATCH_GAP + 0.12, 0, 0, turn).build();
      },
    },
    {
      name: 'addPieces', about: 'Puts gate pieces into a `Parts` (or anything with `add`), each in its role\'s material, turned and moved into place',
      takes: 'target, mats, pieces, x, y, z, yaw', sample: () => addPieces(new Parts(), sampleGateMaterials(), gatePostPieces('stone')).build(),
    },
    {
      name: 'gatePost', about: 'A gate post as a group of meshes, standing at its origin', takes: 'kind, mats, { w, h, sink, mid, tile, cap, side }', kinds: GATE_POST_KINDS,
      sample: (kind = 'precast') => gatePost(kind, sampleGateMaterials()),
    },
    {
      name: 'gateLeaf', about: 'A gate leaf as a group of meshes, its hinge end at the origin and running along +x', takes: 'kind, len, mats, { dir, latch }', kinds: GATE_LEAF_KINDS,
      sample: (kind = 'five-bar') => gateLeaf(kind, 3.0, sampleGateMaterials()),
    },
    {
      name: 'chamferedPostGeometry', about: 'A square post with chamfered edges, its texture to scale', takes: 'w, h, chamfer, tile',
      sample: () => sampleMesh(chamferedPostGeometry(0.2, 1.4).translate(0, 0.7, 0)),
    },
    { name: 'buildBridleGate', about: 'A bridle gate between two iron-capped timber posts, swung shut, its length along z', takes: 'random, fall', sample: () => buildBridleGate(sampleRandom()) },
  ],
};
