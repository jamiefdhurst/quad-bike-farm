// The A-road's direction signs (#1532): the green advance sign before Nether Thornby's turning each way, the pair of green flags across from it and the white
// flag at the turning. What each says is directionFaces.ts and where each stands aRoadFittings.ts; this cuts the boards, prints them all on one picture and
// stands them on galvanised posts. A sign is two geometries, its boards (the printed faces, and their plain grey backs from the same sheet) and its steel, so every sign on the road is drawn in one call for each.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { plateOutline, paintFace, type SignFace } from './directionFaces.ts';
import { canvasTexture } from './outbuildingProps.ts';
import { paletteMaterial } from './kits/palette.ts';
import { signChannel, signFace } from './roadSigns.ts';

const SCALE = 372; // px to a metre of sign
const PLATE = 0.004; // m: the board's thickness
const POST = 0.038; // m: a post's radius
const BEHIND = 0.02; // m: the channels between a board's back and its posts
const GREY = 480; // px a side of the grey the boards' backs are cut from, which is `GREY_ACROSS` m of board
const GREY_ACROSS = 2.4;
const BURIED = 0.4; // m of post under the ground

/** Where a picture is on the sheet, from its lower left. */
export interface SheetSpot { u: number; v: number; du: number; dv: number }
/** One picture with every face on it and a patch of grey for the backs, and where each one is. */
export interface SignSheet { material: THREE.MeshStandardMaterial; faces: ReadonlyMap<string, SheetSpot>; grey: SheetSpot }

/** Prints `faces` in rows on one sheet, tallest first: the wide board before the narrow. */
export function printSigns(faces: readonly SignFace[]): SignSheet {
  const W = 2048;
  const pad = 8;
  const at = new Map<string, { face: SignFace, x: number, y: number }>();
  let [x, y, row] = [pad, pad, 0];
  for (const face of [...faces].sort((a, b) => b.h - a.h || b.w - a.w)) {
    const [w, h] = [face.w * SCALE, face.h * SCALE];
    if (x + w + pad > W) [x, y, row] = [pad, y + row + 2 * pad, 0];
    at.set(face.id, { face, x, y });
    x += Math.ceil(w) + 2 * pad;
    row = Math.max(row, Math.ceil(h));
  }
  if (x + GREY + pad > W) [x, y, row] = [pad, y + row + 2 * pad, 0];
  const grey = { x, y };
  const H = 2 ** Math.ceil(Math.log2(y + Math.max(row, GREY) + pad));
  const map = canvasTexture(W, H, (ctx) => {
    for (const p of at.values()) paintFace(ctx, p.face, p.x, p.y, SCALE, pad);
    // The backs: aluminium painted a flat grey, with the faint streaks the rain leaves down it.
    ctx.fillStyle = '#8b9092';
    ctx.fillRect(grey.x - pad, grey.y - pad, GREY + 2 * pad, GREY + 2 * pad);
    for (let i = 0; i < GREY; i += 3) {
      ctx.fillStyle = `rgba(${Math.sin(i * 0.9) + Math.sin(i * 0.23) > 0 ? '60,66,66' : '190,196,198'},${(0.05 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.31))).toFixed(3)})`;
      ctx.fillRect(grey.x + i, grey.y - pad, 3, GREY + 2 * pad);
    }
  });
  map.anisotropy = 8;
  const material = signFace(map);
  return { material, grey: { u: grey.x / W, v: 1 - (grey.y + GREY) / H, du: GREY / W, dv: GREY / H }, faces: new Map([...at].map(([id, p]) => [id, { u: p.x / W, v: 1 - (p.y + p.face.h * SCALE) / H, du: (p.face.w * SCALE) / W, dv: (p.face.h * SCALE) / H }])) };
}

/** A sign's two geometries: its boards, which take the sheet, and its steel. */
export interface SignParts { printed: THREE.BufferGeometry; steel: THREE.BufferGeometry }

/** Joins the parts of several signs, or of one, into one sign's worth. */
export function joinSigns(parts: readonly SignParts[]): SignParts {
  return { printed: mergeGeometries(parts.map((p) => p.printed), false), steel: mergeGeometries(parts.map((p) => p.steel), false) };
}

const plain = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const out = g.index ? g.toNonIndexed() : g;
  out.clearGroups();
  return out;
};

/** A board: its face's outline cut from plate, the picture on its front and plain grey behind and round its edge. Its foot's middle is at the origin, its back at z = 0. */
function board(face: SignFace, sheet: SignSheet): THREE.BufferGeometry {
  const on = sheet.faces.get(face.id);
  if (!on) throw new RangeError(`no face called ${face.id} is on the sheet`);
  const shape = new THREE.Shape(plateOutline(face).map(([x, y]) => new THREE.Vector2(x, y)));
  const front = new THREE.ShapeGeometry(shape);
  const uv = front.getAttribute('uv');
  const pos = front.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, on.u + (pos.getX(i) / face.w) * on.du, on.v + (pos.getY(i) / face.h) * on.dv);
  front.translate(-face.w / 2, 0, PLATE);
  // The plate without its own front, which would lie so close behind the printed one that it showed through from down the road.
  const whole = new THREE.ExtrudeGeometry(shape, { depth: PLATE, bevelEnabled: false });
  const plate = whole.clone();
  const lid = whole.groups[0].count / 2; // the lids come first, back then front, then the edge
  for (const name of ['position', 'normal', 'uv']) {
    const all = whole.getAttribute(name);
    const kept = [...all.array.slice(0, lid * all.itemSize), ...all.array.slice(2 * lid * all.itemSize)];
    plate.setAttribute(name, new THREE.Float32BufferAttribute(kept, all.itemSize));
  }
  const back = plate.getAttribute('uv');
  const at = plate.getAttribute('position');
  for (let i = 0; i < back.count; i++) back.setXY(i, sheet.grey.u + (at.getX(i) / GREY_ACROSS) * sheet.grey.du, sheet.grey.v + (at.getY(i) / GREY_ACROSS) * sheet.grey.dv);
  plate.translate(-face.w / 2, 0, 0);
  return mergeGeometries([plain(front), plain(plate)], false);
}

const moved = (p: SignParts, m: THREE.Matrix4): SignParts => ({ printed: p.printed.applyMatrix4(m), steel: p.steel.applyMatrix4(m) });

/** A post from `foot` to `top`, capped, at (x, z). */
function post(x: number, z: number, foot: number, top: number): THREE.BufferGeometry[] {
  const tube = new THREE.CylinderGeometry(POST, POST, top - foot, 10, 1, true).translate(x, (foot + top) / 2, z);
  const cap = new THREE.CylinderGeometry(POST + 0.008, POST + 0.008, 0.03, 10).translate(x, top + 0.005, z);
  return [plain(tube), plain(cap)];
}

/** A channel's length across a board `y` m up it, short of the board's edges (a flag's lean in to its point). */
function channelSpan(face: SignFace, y: number): [number, number] {
  const edge = plateOutline(face);
  const xs: number[] = [];
  for (const up of [y - 0.02, y + 0.02]) {
    const hits = edge.flatMap(([x0, y0], i) => {
      const [x1, y1] = edge[(i + 1) % edge.length];
      return (y0 - up) * (y1 - up) < 0 ? [x0 + ((up - y0) / (y1 - y0)) * (x1 - x0)] : [];
    });
    xs.push(Math.min(...hits), -Math.max(...hits));
  }
  return [Math.max(xs[0], xs[2]) + 0.06 - face.w / 2, -Math.max(xs[1], xs[3]) - 0.06 - face.w / 2];
}

/** A board's two channels across its back, and a band round each post at `posts` (x from the board's middle) where they are held. Built as `board` is. */
function fixings(face: SignFace, posts: readonly number[]): THREE.BufferGeometry[] {
  return [0.22, 0.78].flatMap((t) => {
    const y = face.h * t;
    const [from, to] = channelSpan(face, y);
    const channel = signChannel(to - from).geometry.clone().translate((from + to) / 2, y, 0.0005);
    const bands = posts.map((x) => new THREE.CylinderGeometry(POST + 0.005, POST + 0.005, 0.028, 8, 1, true).translate(x, y, -BEHIND - POST));
    return [plain(channel), ...bands.map(plain)];
  });
}

const STACK = 0.05; // m between two flags on the same posts

/**
 * A sign on two posts, looking along +z with the middle of its foot at the origin: `faces` one over another from `foot` m up, the first on top, and each post
 * at `posts` (x, and how high the ground is there), down to its own ground.
 */
export function standSign(faces: readonly SignFace[], sheet: SignSheet, foot: number, posts: ReadonlyArray<{ x: number, ground: number }>): SignParts {
  const parts: SignParts[] = [];
  let y = foot;
  for (const face of [...faces].reverse()) {
    const b = { printed: board(face, sheet), steel: mergeGeometries(fixings(face, posts.map((p) => p.x)), false) };
    parts.push(moved(b, new THREE.Matrix4().makeTranslation(0, y, 0)));
    y += face.h + STACK;
  }
  const top = y - STACK - 0.08; // the caps hidden behind the board
  const all = joinSigns(parts);
  all.steel = mergeGeometries([all.steel, ...posts.flatMap((p) => post(p.x, -BEHIND - POST, p.ground - BURIED, top))], false);
  return all;
}

/** A flag with a face each way on one post at the origin: `ahead` looking along +z and `behind` along -z, their points the same way. */
export function standFlag(ahead: SignFace, behind: SignFace, sheet: SignSheet, foot: number): SignParts {
  const parts = [ahead, behind].map((face, i) => {
    const b = { printed: board(face, sheet), steel: mergeGeometries(fixings(face, i ? [] : [0]), false) };
    return moved(b, new THREE.Matrix4().makeRotationY(i * Math.PI).multiply(new THREE.Matrix4().makeTranslation(0, foot, POST + BEHIND)));
  });
  const all = joinSigns(parts);
  all.steel = mergeGeometries([all.steel, ...post(0, 0, -BURIED, foot + ahead.h - 0.05)], false);
  return all;
}

/** The parts as a group of two meshes, the faces in `sheet`'s material and the rest galvanised. */
export function signModel(parts: SignParts, sheet: SignSheet, name: string): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  const printed = new THREE.Mesh(parts.printed, sheet.material);
  printed.name = 'signFaces';
  const steel = new THREE.Mesh(parts.steel, paletteMaterial('galvanised'));
  steel.name = 'signSteel';
  g.add(printed, steel);
  return g;
}

/** One sign on flat ground, for the bench: `faces` one over another on two posts, or a flag's two on one. */
export function buildDirectionSign(faces: readonly SignFace[], { foot = 1.5, flag = false }: { foot?: number, flag?: boolean } = {}): THREE.Group {
  const sheet = printSigns(faces);
  const [first, second] = faces;
  if (flag && !second) throw new TypeError('a flag has a face each way');
  const apart = Math.max(...faces.map((f) => f.w)) * 0.29;
  const parts = flag ? standFlag(first, second, sheet, foot) : standSign(faces, sheet, foot, [{ x: -apart, ground: 0 }, { x: apart, ground: 0 }]);
  return signModel(parts, sheet, 'directionSign');
}
