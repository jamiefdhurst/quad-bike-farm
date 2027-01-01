// The council's grit bin (#1757), by the lane's northern bend and the A-road's north junction: a squat box of yellow plastic, moulded in one and tapering to its
// foot, under a domed lid on a moulded hinge. It has stood there for years, so the lid is chalky, the sides are dirty, a mower has had one corner and a shovel is
// shut in it. Three meshes: the plastic, what is printed on it or lies about it, and the grass it stands in.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from './outbuildingProps.ts';
import { paintWords, wordsWide } from './directionFaces.ts';
import { chippingGeometry, plantMaterial, tussockModel } from './kits/nature.ts';
import { tinted } from './parts.ts';
import { streamFor } from './propStreams.ts';
import { signFace } from './roadSigns.ts';
import type { Random } from '../core/saveData.ts';

type Rgb = readonly [number, number, number];
/** m: half the bin's width and depth at its rim, its rim's height and how far its foot goes into the ground. */
export const GRIT_BIN = { hx: 0.5, hz: 0.32, rim: 0.535, sunk: 0.28 };

// Linear colours, over the plastic's pale speckled picture.
const YELLOW: Rgb = [0.8, 0.47, 0.03];
const CHALKY: Rgb = [0.86, 0.66, 0.24]; // where the sun has had it
const GRIME: Rgb = [0.13, 0.11, 0.06];
const ALGAE: Rgb = [0.24, 0.27, 0.07];
const BLACK: Rgb = [0.03, 0.033, 0.04];

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** One level of a moulding: how high, its half width and depth, how round its corners are, and how much of the ribs and the handle's recess it has. */
interface Ring { y: number; hx: number; hz: number; r: number; rib?: number; recess?: number }

/** The points round a level, [along a side 0..1, on a rib, in the recess], the sides in the order front, right, back, left. */
const RIB = (at: number, wide: number): Array<[number, number, number]> => [[at - wide, 0, 0], [at - wide * 0.6, 1, 0], [at + wide * 0.6, 1, 0], [at + wide, 0, 0]];
const LONG: Array<[number, number, number]> = [[0, 0, 0], ...RIB(0.1, 0.045), [0.24, 0, 0], [0.37, 0, 0], [0.385, 0, 1], [0.5, 0, 1], [0.615, 0, 1], [0.63, 0, 0], [0.76, 0, 0], ...RIB(0.9, 0.045), [1, 0, 0]];
const SHORT: Array<[number, number, number]> = [[0, 0, 0], ...RIB(0.3, 0.08), [0.5, 0, 0], ...RIB(0.7, 0.08), [1, 0, 0]];
const CORNER = 5;

/** The corners and sides of one level, going round it. */
function around({ y, hx, hz, r, rib = 0, recess = 0 }: Ring): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const [ax, az] = [hx - r, hz - r];
  const sides: Array<{ from: [number, number], to: [number, number], n: [number, number], points: typeof LONG, front: boolean }> = [
    { from: [-ax, hz], to: [ax, hz], n: [0, 1], points: LONG, front: true },
    { from: [hx, az], to: [hx, -az], n: [1, 0], points: SHORT, front: false },
    { from: [ax, -hz], to: [-ax, -hz], n: [0, -1], points: LONG, front: false },
    { from: [-hx, -az], to: [-hx, az], n: [-1, 0], points: SHORT, front: false },
  ];
  sides.forEach(({ from, to, n, points, front }, k) => {
    for (const [t, onRib, inRecess] of points) {
      const push = onRib * rib - (front ? inRecess * recess : 0);
      out.push(new THREE.Vector3(from[0] + (to[0] - from[0]) * t + n[0] * push, y, from[1] + (to[1] - from[1]) * t + n[1] * push));
    }
    const [cx, cz] = [[ax, az], [ax, -az], [-ax, -az], [-ax, az]][k];
    for (let i = 1; i < CORNER; i++) {
      const a = Math.PI / 2 - k * (Math.PI / 2) - (i / CORNER) * (Math.PI / 2);
      out.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
    }
  });
  out.push(out[0].clone());
  return out;
}

/** A moulding through its levels, in order from one end to the other, its picture half a metre a tile. */
function moulded(rings: readonly Ring[], dent: (p: THREE.Vector3) => void = () => {}): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  let up = 0;
  rings.forEach((ring, k) => {
    const points = around(ring);
    const last = rings[k - 1];
    if (last) up += Math.hypot(ring.y - last.y, ring.hz - last.hz);
    let along = 0;
    points.forEach((p, i) => {
      if (i) along += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
      const q = p.clone();
      dent(q);
      pos.push(q.x, q.y, q.z);
      uvs.push(along / 0.5, up / 0.5);
    });
    const n = points.length;
    for (let i = 0; k && i < n - 1; i++) {
      const [a, b] = [(k - 1) * n + i, k * n + i];
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Colours every vertex by where it is and the way it faces. */
function shaded(g: THREE.BufferGeometry, by: (p: THREE.Vector3, n: THREE.Vector3) => Rgb): THREE.BufferGeometry {
  const at = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  const colour = new Float32Array(at.count * 3);
  const [p, n] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < at.count; i++) colour.set(by(p.fromBufferAttribute(at, i), n.fromBufferAttribute(normal, i)), i * 3);
  return g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
}

/** The body's half width and depth `y` m up: it tapers in to its foot. */
const wide = (y: number): number => 0.415 + 0.055 * (y / 0.5);
const deep = (y: number): number => 0.252 + 0.043 * (y / 0.5);

/** Pushed in low on the front's right corner, where the mower caught it. */
function dent(p: THREE.Vector3): void {
  const d = Math.hypot((p.x - 0.43) / 0.16, (p.y - 0.2) / 0.13, (p.z - 0.26) / 0.16);
  const k = 0.045 * Math.exp(-d * d);
  p.x -= k;
  p.z -= k * 0.9;
}

function bodyGeometry(): THREE.BufferGeometry {
  const level = (y: number, out = 0, rib = 0): Ring => ({ y, hx: wide(y) + out, hz: deep(y) + out, r: 0.065, rib });
  const sides = [0.07, 0.1, 0.13, 0.17, 0.21, 0.25, 0.29, 0.33, 0.37, 0.41].map((y, i, all) => level(y, 0, i && i < all.length - 1 ? 0.021 : 0));
  return moulded([
    level(-GRIT_BIN.sunk), level(0, 0.014), level(0.045, 0.014), level(0.055, 0.004), ...sides, level(0.45),
    level(0.485), level(0.49, 0.014), level(0.497, 0.019), level(0.525, 0.019), level(GRIT_BIN.rim, 0.012), level(GRIT_BIN.rim, -0.012), level(0.47, -0.018),
  ], dent);
}

/** The lid, its foot's middle at the rim's height: a skirt down over the rim, a round shoulder and a shallow dome, the handle let into its front. */
function lidGeometry(): THREE.BufferGeometry {
  const ring = (y: number, hx: number, hz: number, r: number, recess = 0): Ring => ({ y, hx, hz, r, recess });
  return moulded([
    ring(0.012, 0.47, 0.296, 0.06), ring(-0.03, 0.484, 0.31, 0.065), ring(-0.035, 0.49, 0.316, 0.07, 0.004), ring(-0.024, 0.498, 0.32, 0.075, 0.032), ring(0.006, 0.498, 0.32, 0.075, 0.036),
    ring(0.016, 0.496, 0.318, 0.075, 0.01), ring(0.024, 0.49, 0.312, 0.078), ring(0.034, 0.472, 0.296, 0.085), ring(0.046, 0.44, 0.266, 0.09), ring(0.062, 0.39, 0.225, 0.09), ring(0.082, 0.28, 0.155, 0.08), ring(0.094, 0.15, 0.08, 0.04), ring(0.097, 0.02, 0.012, 0.008), ring(0.0972, 0.0081, 0.0081, 0.008), ring(0.0972, 0.0002, 0.0002, 0.0001), // shut in the middle
  ]);
}

// The sheet of what isn't moulded: each picture's corner and size, px.
const SHEET = { w: 1024, h: 512 };
const PICTURES = {
  letters: [0, 0, 512, 300], sticker: [520, 4, 180, 120], spill: [0, 310, 500, 200], earth: [512, 310, 508, 200], crack: [720, 4, 130, 150], moss: [870, 0, 150, 120], plain: [870, 130, 150, 150], grit: [720, 170, 140, 130],
} as const;
type Picture = keyof typeof PICTURES;

/** A ragged patch of specks thinning to nothing at its edge. */
function patch(ctx: CanvasRenderingContext2D, [x, y, w, h]: readonly number[], random: Random, colours: readonly string[], n: number, solid: string): void {
  ctx.fillStyle = solid;
  for (let i = 0; i < 70; i++) {
    const [a, d] = [random() * Math.PI * 2, Math.sqrt(random()) * 0.3];
    ctx.beginPath();
    ctx.ellipse(x + w * (0.5 + Math.cos(a) * d), y + h * (0.5 + Math.sin(a) * d), w * (0.04 + random() * 0.06), h * (0.05 + random() * 0.07), a, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < n; i++) {
    const [a, d] = [random() * Math.PI * 2, Math.sqrt(random()) * (0.36 + random() * 0.12)];
    ctx.fillStyle = colours[Math.floor(random() * colours.length)];
    const size = 0.8 + random() * 1.7;
    ctx.fillRect(x + w * (0.5 + Math.cos(a) * d), y + h * (0.5 + Math.sin(a) * d), size, size);
  }
}

/** Everything printed, spilt or grown on it, one picture beside another on a clear sheet. */
export function paintGritBinSheet(ctx: CanvasRenderingContext2D, w: number, h: number, random: Random): void {
  ctx.clearRect(0, 0, w, h);
  const word = (text: string, [x, y]: readonly number[], foot: number, sw: number, colour: string): void => {
    paintWords(ctx, [{ text, x: (-wordsWide(text) / 2) * sw, y: 0, sw, colour }], (mx) => x + mx, (my) => y + foot - my, 1);
  };
  // The stencil, its ink worn off in flecks.
  word('GRIT', [256, 0], 190, 27, '#39403a');
  word('Kelby District Council', [256, 0], 268, 5.1, '#39403a');
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.5 + random() * 0.5})`;
    ctx.fillRect(random() * 512, 20 + random() * 265, 1 + random() * 5, 1 + random() * 2.2);
  }
  ctx.globalCompositeOperation = 'source-over';
  const [sx, sy, sw, sh] = PICTURES.sticker;
  ctx.fillStyle = '#dedccf';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = '#2f6b45';
  ctx.fillRect(sx, sy, sw, 40);
  word('Kelby roads', [sx + sw / 2, sy], 30, 3.2, '#f0eee2');
  word('Empty', [sx + sw / 2, sy], 70, 3.6, '#2a2f2b');
  word('01632 960175', [sx + sw / 2, sy], 102, 2.8, '#2a2f2b');
  patch(ctx, PICTURES.spill, random, ['#8f8b80', '#6f6b61', '#a5a092', '#57534b', '#7f7768'], 11000, '#6b675e');
  patch(ctx, PICTURES.earth, random, ['#5b4a35', '#6f5c42', '#493a29', '#837055', '#7d7564'], 8000, '#5a4934');
  // A crack up from the dent, with the plastic gone white either side of it.
  const [kx, ky, kw, kh] = PICTURES.crack;
  const line = [[0.52, 0.98], [0.44, 0.8], [0.58, 0.64], [0.46, 0.45], [0.55, 0.28], [0.5, 0.06]];
  for (const [colour, thick] of [['#e6d79a', 7], ['#15130e', 2.6]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = thick;
    ctx.beginPath();
    line.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](kx + x * kw, ky + y * kh));
    ctx.moveTo(kx + 0.58 * kw, ky + 0.64 * kh);
    ctx.lineTo(kx + 0.84 * kw, ky + 0.5 * kh);
    ctx.stroke();
  }
  const [mx, my, mw, mh] = PICTURES.moss;
  ctx.fillStyle = '#56682a';
  ctx.fillRect(mx, my, mw, mh);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = ['#3d4d1c', '#748a38', '#8a9c49', '#475a22'][i % 4];
    ctx.fillRect(mx + random() * (mw - 4), my + random() * (mh - 4), 3, 3);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(...PICTURES.plain);
  const [gx, gy, gw, gh] = PICTURES.grit;
  ctx.fillStyle = '#6d685e';
  ctx.fillRect(gx, gy, gw, gh);
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = ['#a39f94', '#57534b', '#bdb8aa', '#8c8375'][i % 4];
    ctx.fillRect(gx + random() * (gw - 4), gy + random() * (gh - 4), 3, 3);
  }
}

/** Moves a geometry's picture (0..1 each way) to one of the sheet's. */
function pictured(g: THREE.BufferGeometry, name: Picture, inset = 0): THREE.BufferGeometry {
  const [x, y, w, h] = PICTURES[name];
  const uv = g.getAttribute('uv') ?? new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2).fill(0.5), 2);
  g.setAttribute('uv', uv);
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = [clamp01(uv.getX(i)) * (1 - 2 * inset) + inset, clamp01(uv.getY(i)) * (1 - 2 * inset) + inset];
    uv.setXY(i, (x + u * w) / SHEET.w, 1 - (y + (1 - v) * h) / SHEET.h);
  }
  return g;
}

let plastic: THREE.MeshStandardMaterial | null = null;
let sheet: THREE.MeshStandardMaterial | null = null;
let grass: THREE.MeshLambertMaterial | null = null;

/** The plastic's picture: near white, as the colour is in the vertices, with its grain, scuffs and the run of the rain down it. */
function paintPlastic(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const random = streamFor('gritBinPlastic');
  ctx.fillStyle = '#ece9e2';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = random() < 0.6 ? `rgba(40,34,22,${0.05 + random() * 0.1})` : `rgba(255,255,255,${0.1 + random() * 0.2})`;
    ctx.fillRect(random() * w, random() * h, 1 + random() * 1.6, 1 + random() * 1.6);
  }
  for (let i = 0; i < 60; i++) { // blotches, faint and broad
    const [x, y, r] = [random() * w, random() * h, 10 + random() * 26];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, random() < 0.6 ? 'rgba(70,60,36,0.1)' : 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(70,60,36,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 22; i++) {
    ctx.strokeStyle = random() < 0.7 ? 'rgba(255,255,255,0.28)' : 'rgba(50,42,24,0.16)';
    ctx.lineWidth = 0.5 + random() * 0.6;
    const [x, y, a] = [random() * w, random() * h, (random() - 0.5) * 0.7];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * (6 + random() * 18), y + Math.sin(a) * 12);
    ctx.stroke();
  }
}

/** What a bin is stood with: which one it is, for its own small differences, and the ground's height under it over its origin's, in its own frame. */
export interface GritBinSpec { id?: string; ground?: (x: number, z: number) => number }

/** A council grit bin, 1 m wide, 0.6 m tall and 0.64 m deep, facing +z from the origin and standing well into the ground, a little off level. */
export function buildGritBin({ id = 'lane', ground = () => 0 }: GritBinSpec = {}): THREE.Group {
  const random = streamFor(`gritBin:${id}`);
  plastic ??= signFace(canvasTexture(256, 256, paintPlastic), { roughness: 0.78, metalness: 0, vertexColors: true });
  sheet ??= signFace(canvasTexture(SHEET.w, SHEET.h, (ctx, w, h) => paintGritBinSheet(ctx, w, h, streamFor('gritBinSheet'))), { roughness: 0.95, metalness: 0, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  grass ??= plantMaterial();
  const bin: Record<'plastic' | 'sheet', THREE.BufferGeometry[]> = { plastic: [], sheet: [] };
  const dirty = random() * 9;

  bin.plastic.push(shaded(bodyGeometry(), (p) => {
    const run = Math.sin(p.x * 23 + dirty) * 0.5 + Math.sin(p.z * 31 + p.x * 9 + dirty * 2) * 0.5;
    const faded = mix(YELLOW, CHALKY, clamp01((p.y - 0.3) / 0.3) * 0.4);
    const green = mix(faded, ALGAE, clamp01(-p.z * 2.4) * clamp01(0.75 - p.y) * 0.7);
    return mix(green, GRIME, clamp01(0.92 - p.y / 0.2 + run * 0.18) * 0.86 + clamp01(run - 0.4) * 0.2);
  }));

  // The lid, ajar on the shovel: lifted about its hinge at the back.
  const lid: typeof bin = { plastic: [], sheet: [] };
  const top = lidGeometry();
  const [topAt, topUv] = [top.getAttribute('position'), top.getAttribute('uv')];
  for (let i = 0; i < topAt.count; i++) if (topAt.getY(i) > 0.02) topUv.setXY(i, topAt.getX(i) / 0.5, topAt.getZ(i) / 0.5); // laid flat over the dome, not drawn in to its middle
  lid.plastic.push(shaded(top, (p, n) => mix(mix(YELLOW, CHALKY, 0.35 + 0.65 * clamp01(n.y)), GRIME, clamp01(-p.y / 0.035) * 0.35 + clamp01((-p.z - 0.24) * 6) * 0.35)));
  for (let i = 0; i < 46; i++) { // grit spilt along its lip and left there
    const chip = tinted(pictured(chippingGeometry(), 'plain'), 0.3 + random() * 0.3);
    const x = i < 17 ? 0.16 + (random() + random() - 1) * 0.16 : (random() - 0.5) * 0.84; // most of it where the shovel goes in
    const s = 0.0025 + random() * 0.004;
    chip.scale(s, s * 0.7, s).rotateY(random() * 6).translate(x, 0.034 - 0.5 * s + random() * 0.002, 0.27 + random() * 0.03);
    lid.sheet.push(chip);
  }
  const shut = new THREE.Matrix4().makeTranslation(0, GRIT_BIN.rim + 0.006, -0.3).multiply(new THREE.Matrix4().makeRotationX(-0.115)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.3));
  for (const g of [...lid.plastic, ...lid.sheet]) g.applyMatrix4(shut);
  bin.plastic.push(...lid.plastic);
  bin.sheet.push(...lid.sheet);

  // The hinge moulded along the back: knuckles turn about from the lid's and the body's, with moss in the groove over them.
  for (let i = 0; i < 7; i++) bin.plastic.push(tinted(new THREE.CylinderGeometry(0.015, 0.015, 0.112, 10).rotateZ(Math.PI / 2), 0.5, 0.33, 0.06).translate((i - 3) * 0.118, GRIT_BIN.rim - 0.004, -0.318));
  for (let i = 0; i < 110; i++) { // more at one end, running together
    const s = 0.003 + random() ** 1.6 * 0.011;
    bin.sheet.push(tinted(pictured(new THREE.IcosahedronGeometry(1, 1), 'moss', 0.05), 0.8 + random() * 0.9).scale(s * 1.4, s * 0.6, s).translate(random() ** 1.5 * 0.84 - 0.42, GRIT_BIN.rim + 0.005 + random() * 0.004, -0.33 + random() * 0.018));
  }

  // What is left in it, seen under the lid, and the shovel shut in it.
  const heap = new THREE.PlaneGeometry(0.92, 0.56, 10, 8).rotateX(-Math.PI / 2);
  const at = heap.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setY(i, 0.514 - 0.016 * Math.hypot(at.getX(i) / 0.46, at.getZ(i) / 0.28) + random() * 0.008);
  heap.computeVertexNormals();
  bin.sheet.push(tinted(pictured(heap, 'grit'), 0.62));
  const shovel = [
    new THREE.CylinderGeometry(0.014, 0.014, 0.5, 10).rotateX(Math.PI / 2).translate(0, 0, 0),
    new THREE.CylinderGeometry(0.012, 0.014, 0.1, 8).rotateX(Math.PI / 2).rotateY(0.6).translate(0.026, 0, 0.287),
    new THREE.CylinderGeometry(0.012, 0.014, 0.1, 8).rotateX(Math.PI / 2).rotateY(-0.6).translate(-0.026, 0, 0.287),
    new THREE.CylinderGeometry(0.014, 0.014, 0.125, 10).rotateZ(Math.PI / 2).translate(0, 0, 0.328),
  ];
  for (const g of shovel) bin.plastic.push(tinted(g, ...BLACK).rotateX(-0.06).rotateY(0.14).translate(0.2, GRIT_BIN.rim + 0.021, 0.2));

  // The stencil, the sticker coming away and the crack, laid on the front as it leans.
  const onFront = (g: THREE.BufferGeometry, x: number, y: number, proud: number, peel = 0): THREE.BufferGeometry => {
    const q = g.getAttribute('position');
    for (let i = 0; i < q.count; i++) {
      const p = new THREE.Vector3(x + q.getX(i), y + q.getY(i), 0);
      const off = peel ? clamp01((q.getX(i) / 0.055 + q.getY(i) / 0.036 - 0.5) * 0.66) : 0; // its top right corner, curling out and down
      p.z = deep(p.y);
      dent(p);
      q.setXYZ(i, p.x - off * off * peel * 0.7, p.y - off * off * peel * 0.8, p.z + proud + Math.sin(off * 2.4) * peel);
    }
    g.computeVertexNormals();
    return g;
  };
  bin.sheet.push(tinted(onFront(pictured(new THREE.PlaneGeometry(0.46, 0.27, 10, 8), 'letters'), -0.03, 0.275, 0.0022), 1));
  bin.sheet.push(tinted(onFront(pictured(new THREE.PlaneGeometry(0.11, 0.073, 8, 6), 'sticker'), 0.27, 0.37, 0.003, 0.03), 0.9));
  // The crack lies on the dent as it is moulded, which stands out from the dent as it is worked out by more than a crack does.
  const crack = onFront(pictured(new THREE.PlaneGeometry(0.16, 0.25, 14, 20), 'crack'), 0.305, 0.185, 0);
  const [body, ray] = [new THREE.Mesh(bin.plastic[0]), new THREE.Raycaster()];
  const on = crack.getAttribute('position');
  for (let i = 0; i < on.count; i++) {
    ray.set(new THREE.Vector3(on.getX(i), on.getY(i), 1), new THREE.Vector3(0, 0, -1));
    const [hit] = ray.intersectObject(body);
    if (hit) on.setZ(i, hit.point.z + 0.003);
  }
  bin.sheet.push(tinted(crack, 1));

  // Stood a little off level, then what lies on the ground about it.
  const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.014 + random() * 0.012, 0, (random() < 0.5 ? -1 : 1) * (0.018 + random() * 0.014)));
  for (const g of [...bin.plastic, ...bin.sheet]) g.applyMatrix4(lean);
  const flat = (name: Picture, w: number, d: number, x: number, z: number, up: number): void => {
    const g = pictured(new THREE.PlaneGeometry(w, d, 10, 8).rotateX(-Math.PI / 2), name);
    g.translate(x, 0, z);
    const q = g.getAttribute('position');
    for (let i = 0; i < q.count; i++) q.setY(i, ground(q.getX(i), q.getZ(i)) + up);
    g.computeVertexNormals();
    bin.sheet.push(tinted(g, 0.95));
  };
  flat('earth', 1.35, 0.95, 0.05, 0.58, 0.014); // trodden bare where it is opened from
  flat('spill', 1.1, 0.5, 0.12, 0.42, 0.021);
  for (let i = 0; i < 150; i++) {
    const side = random();
    const [x, z] = side < 0.75 ? [(random() - 0.45) * 1.1, 0.27 + random() ** 1.7 * 0.55] : [(random() < 0.5 ? -1 : 1) * (0.44 + random() * 0.15), (random() - 0.3) * 0.5];
    const s = 0.003 + random() ** 2.5 * 0.008;
    bin.sheet.push(tinted(pictured(chippingGeometry(), 'plain'), 0.22 + random() * 0.34).scale(s, s * 0.7, s * 0.9).rotateY(random() * 6).translate(x, ground(x, z) + 0.018 + s * 0.3, z));
  }
  // The grass its foot is lost in, all round but where it is trodden.
  const tufts: THREE.BufferGeometry[] = [];
  const spots = [[-0.52, 0.2], [-0.53, -0.02], [-0.5, -0.24], [-0.3, -0.34], [-0.1, -0.35], [0.12, -0.35], [0.33, -0.34], [0.52, -0.22], [0.54, 0], [0.53, 0.19], [-0.42, 0.33], [0.47, 0.34], [-0.2, 0.33], [0.2, 0.34]];
  spots.forEach(([x, z], i) => {
    const front = z > 0.3;
    const [px, pz] = [x + (random() - 0.5) * 0.06, z + (random() - 0.5) * 0.05];
    const low = front && Math.abs(x) < 0.4;
    tufts.push(tussockModel(random, { height: low ? 0.09 : front ? 0.16 : 0.24 + random() * 0.14, blades: low ? 12 : 24, width: 0.022 }).scale(0.9, 1, front ? 0.35 : 0.55).rotateY(Math.abs(x) > 0.45 && !front ? Math.PI / 2 : i % 2 ? Math.PI : 0).translate(px, ground(px, pz) - 0.01, pz));
  });

  const g = new THREE.Group();
  g.name = 'gritBin';
  const add = (name: string, parts: THREE.BufferGeometry[], material: THREE.Material): void => {
    const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
    const m = new THREE.Mesh(merged, material);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  add('gritBinBody', bin.plastic, plastic);
  add('gritBinSheet', bin.sheet, sheet);
  add('gritBinGrass', tufts, grass);
  return g;
}
