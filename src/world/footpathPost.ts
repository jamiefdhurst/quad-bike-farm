// The fingerpost where the footpath to Upper Thornby leaves Back Lane (#1753): a squared softwood post gone silver-grey, sawn to a point on top, with one painted
// plank bolted across its face and cut to a point the way the path goes. Lettered on both faces, as walkers come from both ways along the lane. The paint is
// peeling, the bolts have rusted, lichen has the top, and nettles and long grass have its foot.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from './outbuildingProps.ts';
import { paintWords, type FaceText } from './directionFaces.ts';
import { boltsMesh } from './kits/fixings.ts';
import { weedMaterial, weedModel, WEED_HEIGHT } from './kits/nature.ts';
import { paletteMaterial } from './kits/palette.ts';
import { shadedTimberMaterial } from './kits/timber.ts';
import { weatheredPost } from './laneGateProps.ts';
import { tinted } from './parts.ts';
import { streamFor } from './propStreams.ts';
import { signFace } from './roadSigns.ts';
import type { Random } from '../core/saveData.ts';

/** m: the post's width and height, how far it goes into the ground, and the arm: its two ends from the post's middle, where its point starts, its depth, thickness and height up the post. */
export const FOOTPATH_POST = { wide: 0.112, tall: 2.12, sunk: 0.7, arm: { from: -0.12, shoulder: 0.765, to: 0.875, high: 0.19, thick: 0.036, up: 1.82 } };
/** What it says: the words, then the place and the miles. */
export const FOOTPATH_WORDS = ['PUBLIC FOOTPATH', 'Upper Thornby 1'] as const;

const { arm: ARM } = FOOTPATH_POST;
const LONG = ARM.to - ARM.from;
const SHEET = { w: 1024, h: 512 };
const PX = SHEET.w / LONG; // px a metre of the arm's faces
const FACE_HIGH = Math.ceil(ARM.high * PX);
const DISC = { x: 60, y: 456, r: 48 };
const LICHEN = { x: 130, y: 410, w: 200, h: 96 };
const PLAIN = { x: 350, y: 420, w: 80, h: 70 };

/** The letters, in metres from the post's middle along the arm and from its foot: the capitals across it, the place and the miles under them. */
export const armWords = (from: number): FaceText[] => [
  { text: FOOTPATH_WORDS[0], x: from, y: 0.098, sw: 0.0088, colour: '#e9e4d0' },
  { text: FOOTPATH_WORDS[1], x: from, y: 0.034, sw: 0.0068, colour: '#e9e4d0' },
];

const GREY = ['#8f897d', '#7c766a', '#a29c8f', '#6d675c'];

/** One face of the arm as whoever stands before it sees it, its foot at `foot` px: its point to their right, or to their left on the back. */
function paintArm(ctx: CanvasRenderingContext2D, foot: number, right: boolean, random: Random): void {
  const top = foot - FACE_HIGH;
  const px = (x: number): number => (right ? x - ARM.from : ARM.to - x) * PX; // x m along the arm from the post
  const py = (y: number): number => foot - y * PX;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, SHEET.w, FACE_HIGH);
  ctx.clip();
  ctx.fillStyle = '#2c4a33';
  ctx.fillRect(0, top, SHEET.w, FACE_HIGH);
  for (let i = 0; i < 1500; i++) { // brushed on along the plank, and chalked by the sun since
    ctx.fillStyle = random() < 0.5 ? `rgba(150,172,140,${0.03 + random() * 0.07})` : `rgba(12,24,14,${0.04 + random() * 0.08})`;
    ctx.fillRect(random() * SHEET.w, top + random() * FACE_HIGH, 10 + random() * 70, 1 + random() * 2);
  }
  // The words begin clear of the post on the front; on the back they run from the point's shoulder to the post.
  const words = armWords(right ? 0.085 : 0);
  paintWords(ctx, words, right ? px : (x) => px(0.705) + x * PX, py, PX);
  // The waymark: a yellow arrow the way the path goes.
  const [cx, cy, a] = [px(0.772), py(ARM.high / 2), (right ? 1 : -1) * 0.033 * PX];
  ctx.fillStyle = '#e3b61f';
  ctx.beginPath();
  [[1, 0], [0, -0.95], [0, -0.38], [-1, -0.38], [-1, 0.38], [0, 0.38], [0, 0.95]].forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](cx + x * a, cy + y * Math.abs(a)));
  ctx.closePath();
  ctx.fill();
  // Gone to bare timber along its edges and ends, and in flakes over the rest.
  const bare = (x: number, y: number, long: number, high: number): void => {
    ctx.fillStyle = GREY[Math.floor(random() * 2)];
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const t = (i / 12) * Math.PI * 2;
      const k = 0.7 + random() * 0.45;
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(t) * long * k, y + Math.sin(t) * high * k);
    }
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = GREY[2 + Math.floor(random() * 2)];
      ctx.fillRect(x - long * 0.6, y + (random() - 0.5) * high * 1.1, long * (0.5 + random() * 0.7), 1);
    }
  };
  for (let i = 0; i < 64; i++) bare(random() * SHEET.w, random() < 0.55 ? top + random() * 3 : foot - random() * 3, 14 + random() * 44, 3 + random() * 8);
  for (const end of [px(ARM.from), px(ARM.to)]) for (let i = 0; i < 9; i++) bare(end + (random() - 0.5) * 20, top + random() * FACE_HIGH, 8 + random() * 24, 5 + random() * 12);
  for (let i = 0; i < 24; i++) bare(random() * SHEET.w, top + random() * FACE_HIGH, 3 + random() * 13, 1 + random() * 3);
  // Splits along the grain, one of them through the upper bolt.
  const split = (x: number, y: number, long: number, thick: number): void => {
    ctx.strokeStyle = '#1e1a14';
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 1; i <= 7; i++) ctx.lineTo(x + (long * i) / 7, y + (random() - 0.5) * 3 + i * 0.35);
    ctx.stroke();
  };
  for (let i = 0; i < 6; i++) split(random() * SHEET.w * 0.8, top + FACE_HIGH * (0.12 + random() * 0.8), 70 + random() * 150, 1 + random() * 1.3);
  split(right ? 0 : SHEET.w, py(0.143), (right ? 1 : -1) * 0.25 * PX, 3);
  // Rust run down from the bolts.
  for (const y of [0.143, 0.047]) {
    const run = ctx.createLinearGradient(0, py(y), 0, py(y) + 50);
    run.addColorStop(0, 'rgba(110,52,20,0.75)');
    run.addColorStop(1, 'rgba(110,52,20,0)');
    ctx.fillStyle = run;
    ctx.fillRect(px(0) - 11, py(y), 22, 50);
  }
  // Green along the top where the wet lies, and lichen in rounds.
  const wet = ctx.createLinearGradient(0, top, 0, top + FACE_HIGH * 0.3);
  wet.addColorStop(0, 'rgba(104,122,58,0.7)');
  wet.addColorStop(1, 'rgba(104,122,58,0)');
  ctx.fillStyle = wet;
  ctx.fillRect(0, top, SHEET.w, FACE_HIGH * 0.3);
  for (let i = 0; i < 34; i++) lichen(ctx, random() * SHEET.w, top + random() ** 1.8 * FACE_HIGH, 3 + random() * 8, random);
  ctx.restore();
}

/** A round of lichen, pale grey-green with a crumbled edge. */
function lichen(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, random: Random): void {
  const colours = random() < 0.25 ? ['#c2a53a', '#a98d2c'] : ['#b9c0a6', '#98a287'];
  for (let i = 0; i < 26; i++) {
    const [a, d] = [random() * Math.PI * 2, Math.sqrt(random()) * r];
    ctx.fillStyle = colours[i % 2];
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.1 + random() * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Both faces of the arm, one under the other, then the old waymark disc, lichen on a clear ground and a plain white to be coloured. */
export function paintFootpathSheet(ctx: CanvasRenderingContext2D, w: number, h: number, random: Random): void {
  ctx.clearRect(0, 0, w, h);
  paintArm(ctx, FACE_HIGH, true, random);
  paintArm(ctx, FACE_HIGH * 2, false, random);
  const { x, y, r } = DISC;
  const round = (colour: string, size: number): void => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  };
  round('#6f3f22', r);
  round('#b9b29a', r * 0.86);
  ctx.fillStyle = '#c9a032';
  ctx.beginPath();
  [[0.7, 0], [0, -0.55], [0, -0.22], [-0.65, -0.22], [-0.65, 0.22], [0, 0.22], [0, 0.55]].forEach(([dx, dy], i) => ctx[i ? 'lineTo' : 'moveTo'](x + dx * r, y + dy * r));
  ctx.fill();
  for (let i = 0; i < 260; i++) { // rusted through its enamel, most at the rim and the nail
    const [a, d] = [random() * Math.PI * 2, random() < 0.6 ? r * (0.62 + random() * 0.34) : r * random() * 0.3];
    ctx.fillStyle = ['#7a4323', '#8f5429', '#57301b'][i % 3];
    ctx.fillRect(x + Math.cos(a) * d - 2, y + Math.sin(a) * d - 2, 2 + random() * 5, 2 + random() * 5);
  }
  for (let i = 0; i < 8; i++) lichen(ctx, LICHEN.x + 20 + random() * (LICHEN.w - 40), LICHEN.y + 18 + random() * (LICHEN.h - 36), 7 + random() * 10, random);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(PLAIN.x, PLAIN.y, PLAIN.w, PLAIN.h);
}

let timber: THREE.MeshStandardMaterial | null = null;
let face: THREE.MeshStandardMaterial | null = null;

/** Lays a geometry's picture (0..1 each way) on a part of the sheet, in px. */
function pictured(g: THREE.BufferGeometry, x: number, y: number, w: number, h: number): THREE.BufferGeometry {
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET.w, 1 - (y + (1 - uv.getY(i)) * h) / SHEET.h);
  return g;
}
const plain = (g: THREE.BufferGeometry, r: number, gr = r, b = gr): THREE.BufferGeometry => tinted(pictured(g, PLAIN.x + 8, PLAIN.y + 8, PLAIN.w - 16, PLAIN.h - 16), r, gr, b);

/** The arm's outline from its square end, its foot at nought. */
const ARM_SHAPE: ReadonlyArray<readonly [number, number]> = [[ARM.from, 0], [ARM.shoulder, 0], [ARM.to, ARM.high / 2], [ARM.shoulder, ARM.high], [ARM.from, ARM.high]];

/** The arm's two painted faces, and its edges in bare timber, its foot's middle line on the post at the origin. */
function armGeometry(random: Random): { faces: THREE.BufferGeometry, edges: THREE.BufferGeometry } {
  const shape = new THREE.Shape(ARM_SHAPE.map(([x, y]) => new THREE.Vector2(x, y)));
  const faces = [1, -1].map((way) => {
    const g = new THREE.ShapeGeometry(shape);
    const [at, uv] = [g.getAttribute('position'), g.getAttribute('uv')];
    const row = way > 0 ? 0 : 1;
    for (let i = 0; i < at.count; i++) {
      const along = (at.getX(i) - ARM.from) / LONG;
      uv.setXY(i, way > 0 ? along : 1 - along, 1 - ((row + 1) * FACE_HIGH - at.getY(i) * PX) / SHEET.h);
    }
    if (way < 0) { // turned to face back
      const index = g.index;
      if (index) for (let i = 0; i < index.count; i += 3) [index.array[i], index.array[i + 1]] = [index.array[i + 1], index.array[i]];
      g.computeVertexNormals();
    }
    return tinted(g.translate(0, 0, (way * ARM.thick) / 2).toNonIndexed(), 1);
  });
  const edges = ARM_SHAPE.map(([x0, y0], i) => {
    const [x1, y1] = ARM_SHAPE[(i + 1) % ARM_SHAPE.length];
    const long = Math.hypot(x1 - x0, y1 - y0);
    const g = new THREE.PlaneGeometry(long, ARM.thick, 4, 1).rotateX(Math.PI / 2).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    return i === 3 ? tinted(g.toNonIndexed(), 0.62, 0.7, 0.44) : tinted(g.toNonIndexed(), 0.66 + random() * 0.12, 0.64, 0.58); // green along its top
  });
  return { faces: mergeGeometries(faces), edges: mergeGeometries(edges) };
}

/** What a fingerpost is stood with: the ground's height about it over its origin's, in its own frame. */
export interface FootpathPostSpec { ground?: (x: number, z: number) => number }

/**
 * The footpath's fingerpost, standing at the origin with its arm along +x. Its post goes 0.7 m into the ground, deeper than any slope takes the ground away from
 * it, and it leans a little. Everything dealt is from a stream of its own.
 */
export function buildFingerpost({ ground = () => 0 }: FootpathPostSpec = {}): THREE.Group {
  const random = streamFor('footpathPost');
  timber ??= shadedTimberMaterial(streamFor('footpathPostTimber'), [150, 144, 132]);
  face ??= signFace(canvasTexture(SHEET.w, SHEET.h, (ctx, w, h) => paintFootpathSheet(ctx, w, h, streamFor('footpathPostFace'))), { roughness: 0.9, metalness: 0, alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide });
  const { wide, tall, sunk } = FOOTPATH_POST;
  const half = wide / 2;
  const wood: THREE.BufferGeometry[] = [];
  const print: THREE.BufferGeometry[] = [];
  // Damp and green at the foot, silver above, a polished band where walkers lean, and green again at the top.
  wood.push(weatheredPost({
    wide, tall, cap: 0.05, lengths: [-sunk, 0, 0.1, 0.28, 0.6, 0.98, 1.06, 1.3, 1.4, 1.95, 2.04],
    shade: (y) => (y < 0.05 ? [0.3, 0.29, 0.22] : y < 0.2 ? [0.42, 0.48, 0.32] : y < 0.5 ? [0.66, 0.68, 0.56] : y > 1.05 && y < 1.33 ? [1.14, 0.98, 0.78] : y > 2 ? [0.58, 0.66, 0.42] : y > 1.9 ? [0.74, 0.77, 0.62] : [0.92, 0.91, 0.88]),
  }));
  // Splits down its faces, and lichen on them by the top.
  for (let i = 0; i < 9; i++) {
    const turn = (i % 4) * (Math.PI / 2);
    const long = 0.16 + random() * 0.4;
    const crack = new THREE.PlaneGeometry(0.0022 + random() * 0.0024, long, 1, 7); // opening and closing down its length, and wandering with the grain
    const at = crack.getAttribute('position');
    for (let k = 0; k < at.count; k++) {
      const t = at.getY(k) / long + 0.5;
      at.setX(k, at.getX(k) * Math.sin(t * Math.PI) + Math.sin(t * 9 + i) * 0.0022);
    }
    wood.push(tinted(crack.translate((random() - 0.5) * 0.06, 0.4 + random() * 1.3, half + 0.0008 + i * 0.0005).rotateY(turn), 0.2, 0.17, 0.14));
  }
  for (let i = 0; i < 12; i++) {
    const s = 0.05 + random() * 0.04;
    const g = pictured(new THREE.PlaneGeometry(s, s * 0.7), LICHEN.x + random() * 90, LICHEN.y, 100, LICHEN.h);
    print.push(tinted(g.rotateZ(random() * 0.8).translate((random() - 0.5) * 0.04, 2.08 - random() ** 1.5 * 0.9, half + 0.00105 + i * 0.0005).rotateY((1 + (i % 3)) * (Math.PI / 2)), 1));
  }
  // The arm on the post's face, a degree and a half off level, its plank weathered where it has no paint.
  const plank = armGeometry(random);
  const hung = new THREE.Matrix4().makeTranslation(0, ARM.up, half + ARM.thick / 2).multiply(new THREE.Matrix4().makeRotationZ(-0.026)).multiply(new THREE.Matrix4().makeTranslation(0, -ARM.high / 2, 0));
  print.push(plank.faces.applyMatrix4(hung));
  wood.push(plank.edges.applyMatrix4(hung));
  const bolt = (x: number, y: number): [number, number, number] => {
    const p = new THREE.Vector3(x, y, ARM.thick / 2 + 0.002).applyMatrix4(hung);
    return [p.x, p.y, p.z];
  };
  const bolts = boltsMesh([bolt(0, 0.143), bolt(0, 0.047)], [0, 0, 1], paletteMaterial('rust', { colour: 0xffc9a8 }), { size: 0.024, kind: 'dome', washer: true, name: 'fingerpostBolts' });
  // The old disc nailed under it.
  print.push(tinted(pictured(new THREE.CircleGeometry(0.036, 22), DISC.x - DISC.r, DISC.y - DISC.r, 2 * DISC.r, 2 * DISC.r).rotateZ(0.2).translate(0.004, 1.58, half + 0.004), 1));
  wood.push(tinted(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 22, 1, true).rotateX(Math.PI / 2).translate(0.004, 1.58, half + 0.002), 0.4, 0.2, 0.1));
  wood.push(tinted(new THREE.CylinderGeometry(0.005, 0.005, 0.005, 8).rotateX(Math.PI / 2).translate(0.004, 1.58, half + 0.006), 0.25, 0.13, 0.08));
  // Sheep's wool, caught on a splinter at the height of a fleece as one rubbed by.
  const snag = new THREE.Vector3(half, 0.72, 0.03);
  for (let i = 0; i < 48; i++) {
    const long = 0.03 + random() * 0.06;
    const g = new THREE.PlaneGeometry(0.0035, long, 1, 5);
    const at = g.getAttribute('position');
    const [bend, out] = [(random() - 0.5) * 0.05, 0.004 + random() * 0.022];
    for (let k = 0; k < at.count; k++) {
      const t = at.getY(k) / long - 0.5; // 0 at its top, -1 at its loose end
      at.setXYZ(k, at.getX(k) + Math.sin(t * 5) * bend, t * long, -t * out);
    }
    g.computeVertexNormals();
    print.push(plain(g, 0.88, 0.84, 0.74).rotateY(Math.PI / 2 + (random() - 0.5) * 1.6).translate(snag.x + 0.002 + random() * 0.006, snag.y + (random() - 0.5) * 0.03, snag.z + (random() - 0.5) * 0.04));
  }

  const g = new THREE.Group();
  g.name = 'fingerpost';
  const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.018, 0, -0.024));
  const add = (name: string, parts: THREE.BufferGeometry[], material: THREE.Material): void => {
    const m = new THREE.Mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))), material);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  for (const p of [...wood, ...print]) p.applyMatrix4(lean);
  bolts.geometry.applyMatrix4(lean);
  add('fingerpostTimber', wood, timber);
  add('fingerpostFace', print, face);
  g.add(bolts);
  // Nettles on the side away from the road, and grass left long all round where no mower gets.
  const weeds: THREE.BufferGeometry[] = [];
  const stand = (kind: 'nettle' | 'grass', x: number, z: number, high: number): void => {
    const s = high / WEED_HEIGHT[kind];
    weeds.push(weedModel(kind, random).scale(s, s, s).rotateY(random() * 6).translate(x, ground(x, z) - 0.03, z));
  };
  for (const [x, z] of [[0.16, -0.2], [-0.17, -0.16], [0.02, -0.28], [0.27, -0.06]]) stand('nettle', x, z, 0.5 + random() * 0.24);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + random() * 0.4;
    const r = 0.11 + random() * 0.13;
    stand('grass', Math.cos(a) * r, Math.sin(a) * r, 0.3 + random() * 0.18);
  }
  add('fingerpostWeeds', weeds, weedMaterial('nettle'));
  return g;
}
