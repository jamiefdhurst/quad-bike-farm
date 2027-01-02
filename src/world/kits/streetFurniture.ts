// Street furniture (#1474): what stands at a road's edge or a house's back door and isn't the road's own. Begun with the wheelie bin, as the bin stand
// at the drive's end built the second set of bins after the neighbour's: the ribbed side they share (`binTexture`), one material for every bin and box
// (`wheelieBinMaterial`, its colours in the vertices, so a stand of bins is one draw call), a moulded wheelie bin and a recycling box with its net.
// The neighbour's bins by her front wall and the stand's at the drive's end are both the moulded bin, each with its own house number.
// A village street's castings (#1546) are here too: a pillar box, a lamp post with a hung lantern and a bench with cast ends, all in one material off one sheet (streetCastingsTextures.ts).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, worldBox } from '../outbuildingProps.ts';
import { paintedSteelTexture } from './metal.ts';
import { plank, timberTexture } from './timber.ts';
import { streamFor } from '../propStreams.ts';
import { sampleMesh, texturePanel, materialBall, type Kit } from './catalogue.ts';
import { BUS_PATCHES, BUS_SHEET, busStopSheet } from '../busStopTextures.ts';
import { FLAG } from '../busStops.ts';
import { onSheet, type Patch } from '../shopFrontTextures.ts';
import { castingsLit, castingsRough, castingsTexture } from '../streetCastingsTextures.ts';
import { lampGlassGeometry, lampNumberGeometry, streetLampGeometry, pillarBoxGeometry, streetBenchGeometry, type InTwo } from '../streetCastingsModels.ts';

type Texture = THREE.CanvasTexture<HTMLCanvasElement>;
type RGB = readonly [number, number, number];
/** Where on the bin's texture a face takes its look: `[u0, u1, v0, v1]`. */
type Rect = readonly [number, number, number, number];

/** A wheelie bin's body in greyscale (the material's colour tints it): vertical ribs and a moulded band, one tile being the bin's side. */
export function binTexture(random: () => number): Texture {
  return canvasTexture(128, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#d6d6d6';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.13)';
      ctx.fillRect(x, 10, 3, h - 10);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 3, 10, 2, h - 10);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, 4, w, 5); // the rim under the lid
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; // house number, stencilled
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('14', w * 0.38, h * 0.55);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(30,28,20,${0.04 + random() * 0.08})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 2 + random() * 10);
    }
  });
}

// The texture's parts: the ribs either side of its own number (a bin's number is painted, `houseNumber`), the lid's and the plain band over the rim.
const RIBS: Rect = [0, 0.34, 0.06, 0.92];
const LID: Rect = [0, 1, 0.06, 0.38];
const PLAIN: Rect = [0.1, 0.9, 0.972, 0.99];

let shared: THREE.MeshStandardMaterial | null = null;
/** The one material every wheelie bin and recycling box is drawn in: the ribbed side tinted by each part's colour in its vertices. */
export function wheelieBinMaterial(): THREE.MeshStandardMaterial {
  shared ??= new THREE.MeshStandardMaterial({ map: binTexture(() => 0), vertexColors: true, roughness: 0.78 }); // its streaks all in a corner: they read as wood grain on a bin
  shared.name = 'wheelie bin';
  return shared;
}

const tone = (hex: string): RGB => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * A part for the shared material: `geo` (already in place) made non-indexed, coloured by `colour` (a colour, or one for each point), and its texture
 * taken from `rect` (one for every face, or one by the face's outward direction).
 */
export function binPart(geo: THREE.BufferGeometry, colour: RGB | ((x: number, y: number, z: number, n: THREE.Vector3) => RGB), rect: Rect | ((n: THREE.Vector3) => Rect) = PLAIN): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const normal = g.getAttribute('normal');
  const colours = new Float32Array(pos.count * 3);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(normal, i);
    colours.set(typeof colour === 'function' ? colour(pos.getX(i), pos.getY(i), pos.getZ(i), n) : colour, i * 3);
    const [u0, u1, v0, v1] = typeof rect === 'function' ? rect(n) : rect;
    uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return g;
}

/**
 * A box tapering from `wb` by `db` at `y0` to `wt` by `dt` at `y1`, in `rows` bands closer together at its foot (where the dirt is), its top and
 * bottom left open. Each face's texture comes from `rect` by its direction, before the taper.
 */
function tapered(wb: number, db: number, wt: number, dt: number, y0: number, y1: number, colour: (y: number, x: number, z: number) => RGB, rect: (n: THREE.Vector3) => Rect): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(1, 1, 1, 4, 6, 4).toNonIndexed();
  const pos = box.getAttribute('position');
  const uv = box.getAttribute('uv');
  const normal = box.getAttribute('normal');
  const p: number[] = [];
  const t2: number[] = [];
  const c: number[] = [];
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(normal, i);
    if (Math.abs(n.y) > 0.5) continue; // the open top and bottom (a triangle's three points share its direction)
    const t = Math.pow(pos.getY(i) + 0.5, 1.6);
    const y = y0 + t * (y1 - y0);
    const x = pos.getX(i) * (wb + (wt - wb) * t);
    const z = pos.getZ(i) * (db + (dt - db) * t);
    p.push(x, y, z);
    const [u0, u1, v0, v1] = rect(n);
    t2.push(u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * t); // up the side as it is drawn, so the number stays half way up
    c.push(...colour(y, x, z));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(t2, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  out.computeVertexNormals();
  return out;
}

const facing = (front: Rect, sides: Rect, top: Rect = PLAIN) => (n: THREE.Vector3): Rect => (n.y > 0.5 ? top : n.z > 0.5 ? front : n.y < -0.5 ? PLAIN : sides);
const boxAt = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const rod = (r: number, len: number, x: number, y: number, z: number, seg = 10): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2).translate(x, y, z);

/** A wheelie bin's colours by name: its body, its lid and the dirt splashed up round its foot; and its house number, of the digits 1, 4 and 7. */
export interface WheelieBinColours { body: string, lid: string, dirt?: string, number?: string }

/**
 * A moulded wheelie bin, about 180 litres, standing on its feet and wheels at the origin: a ribbed body widening to its rim, a hinged lid with a lip
 * at its opening edge, a handle bar on two arms, an axle and two wheels at the hinge side (+z, the side you wheel it by), the house number painted in
 * white on that side, and dirt round its foot. One geometry for `wheelieBinMaterial`, its colours in its vertices.
 */
export function wheelieBin({ body, lid, dirt = '#5e4e3a', number = '14' }: WheelieBinColours): THREE.BufferGeometry {
  const B = tone(body);
  const L = tone(lid);
  const D = tone(dirt);
  const black = tone('#232425');
  const H = 0.98;
  const wt = 0.52;
  const dt = 0.66;
  const parts: THREE.BufferGeometry[] = [];
  const muddy = (y: number, x = 0, z = 0): RGB => { // splashed up unevenly, higher in places
    const edge = 0.17 + 0.07 * Math.sin(x * 41 + z * 17) * Math.sin(x * 13 - z * 29);
    return mix(D, B, Math.min(1, Math.max(0, (y - 0.07) / edge)));
  };
  parts.push(tapered(0.44, 0.56, wt, dt, 0.06, H, muddy, facing(RIBS, RIBS)));
  parts.push(...houseNumber(number, 0.06, H, 0.56 / 2, dt / 2, 0.56)); // painted on the handle's side, half way up
  parts.push(binPart(boxAt(wt + 0.02, 0.05, dt + 0.02, 0, H - 0.02, 0), B, facing(PLAIN, PLAIN))); // the rim
  parts.push(binPart(boxAt(wt + 0.04, 0.035, dt + 0.04, 0, H + 0.0215, 0), L, facing(PLAIN, PLAIN, LID))); // the lid
  parts.push(binPart(boxAt(wt, 0.064, 0.027, 0, H + 0.002, -(dt / 2 + 0.0215)), L)); // its lip, to lift it by
  for (const x of [-0.18, 0.18]) parts.push(binPart(rod(0.014, 0.08, x, H + 0.012, dt / 2 + 0.02), L)); // the hinge's knuckles
  for (const x of [-0.2, 0.2]) parts.push(binPart(boxAt(0.03, 0.03, 0.08, x, H - 0.05, dt / 2 + 0.03), B)); // the handle's arms
  parts.push(binPart(rod(0.016, wt - 0.06, 0, H - 0.05, dt / 2 + 0.06, 12), B)); // and its bar
  parts.push(binPart(rod(0.012, 0.56, 0, 0.098, 0.25, 8), tone('#6a6e70'))); // the axle
  for (const s of [-1, 1]) {
    parts.push(binPart(rod(0.1, 0.05, s * 0.258, 0.098, 0.25, 16), black)); // a wheel
    parts.push(binPart(rod(0.035, 0.012, s * 0.287, 0.098, 0.25, 10), tone('#4a4d4f'))); // its hub
  }
  for (const x of [-0.15, 0.15]) parts.push(binPart(boxAt(0.06, 0.075, 0.08, x, 0.0375, -0.2), muddy(0))); // the feet at the front
  return merged(parts);
}

// The painted digits' strokes, about their cell's centre: [x, y, width, height, tilt in the face]; the strokes are 18 mm wide.
const S = 0.018;
const DIGITS: Record<string, readonly (readonly number[])[]> = {
  1: [[0.005, 0, S, 0.12], [-0.008, 0.045, 0.026, S]], // the upright and its flag
  4: [[0.015, 0, S, 0.12], [-0.01, -0.012, 0.06, S], [-0.028, 0.026, S, 0.058]], // the upright, the bar and the arm
  7: [[0, 0.051, 0.06, S], [0.01, -0.008, S, 0.11, -0.3]], // the top and the stroke down from it
};

/**
 * A house number of two digits painted in white on a bin's side that runs from half-depth `zb` at `y0` to `zt` at `y1`, its digits 12 cm tall
 * centred at `y`: strokes standing 2 mm off the face, leaning back with it.
 */
function houseNumber(number: string, y0: number, y1: number, zb: number, zt: number, y: number): THREE.BufferGeometry[] {
  const white = tone('#ecebe3');
  const lean = Math.atan2(zt - zb, y1 - y0);
  const zAt = (yy: number): number => zb + ((zt - zb) * (yy - y0)) / (y1 - y0);
  const stroke = (x: number, yy: number, w: number, h: number, tilt = 0): THREE.BufferGeometry => binPart(new THREE.BoxGeometry(w, h, 0.006).rotateZ(tilt).rotateX(lean).translate(x, yy, zAt(yy) - 0.001 * Math.cos(lean)), white);
  return [...number].flatMap((d, i) => (DIGITS[d] ?? []).map(([x, dy, w, h, tilt]) => stroke((i - 0.5) * 0.1 + x, y + dy, w, h, tilt)));
}

/** A colour by name for a recycling box, its net and what is in it. */
export interface RecyclingBoxColours { box: string, net: string }

/**
 * A kerbside recycling box about 0.5 by 0.38 m and 0.34 m tall, open at the top with a rolled rim, bottles, a can and paper in it and a net
 * stretched over them, its cords hooked under the rim. One geometry for `wheelieBinMaterial`.
 */
export function recyclingBox({ box, net }: RecyclingBoxColours, random: () => number): THREE.BufferGeometry {
  const B = tone(box);
  const N = tone(net);
  const H = 0.34;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tapered(0.44, 0.32, 0.5, 0.38, 0, H, (y: number) => mix(tone('#4c4232'), B, Math.min(1, y / 0.12)), facing(RIBS, RIBS)));
  for (const s of [-1, 1]) { // the rim, rolled over: two long sides and two short, the short a little lower so no two tops share a plane
    parts.push(binPart(boxAt(0.52, 0.03, 0.03, 0, H - 0.005, s * 0.19), B));
    parts.push(binPart(boxAt(0.03, 0.026, 0.38, s * 0.25, H - 0.009, 0), B));
  }
  parts.push(binPart(boxAt(0.48, 0.01, 0.36, 0, H - 0.09, 0), tone('#2a2c2e'))); // the dark under what is in it
  parts.push(binPart(boxAt(0.22, 0.012, 0.16, -0.12, H - 0.075, -0.07).rotateZ(0.12), tone('#9a7a52'))); // folded card, propped
  parts.push(binPart(boxAt(0.2, 0.012, 0.15, -0.08, H - 0.06, 0.08).rotateY(0.15), tone('#d8d4c8'))); // a newspaper
  for (let i = 0; i < 4; i++) parts.push(binPart(boxAt(0.14, 0.006, 0.012, -0.08, H - 0.053, 0.04 + i * 0.025).rotateY(0.15), tone('#6a6a66'))); // its print, in columns
  parts.push(binPart(boxAt(0.16, 0.03, 0.12, -0.13, H - 0.076, 0.11).rotateY(-0.3), tone('#c8b48a'))); // a cereal packet, flattened
  parts.push(binPart(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 10).rotateX(Math.PI / 2).rotateY(0.5).translate(0.1, H - 0.05, -0.04), tone('#4f7f4a'))); // a bottle, lying
  parts.push(binPart(new THREE.CylinderGeometry(0.033, 0.033, 0.11, 10).rotateZ(Math.PI / 2 + 0.2 * random()).translate(0.13, H - 0.055, 0.1), tone('#9aa0a4'))); // a can
  for (const z of [-0.12, -0.04, 0.04, 0.12]) parts.push(binPart(boxAt(0.54, 0.006, 0.006, 0, H + 0.016, z), N)); // the net's cords along
  for (const x of [-0.18, -0.06, 0.06, 0.18]) parts.push(binPart(boxAt(0.006, 0.006, 0.42, x, H + 0.022, 0), N)); // and across, over them
  for (const s of [-1, 1]) for (const x of [-0.18, 0.18]) parts.push(binPart(boxAt(0.006, 0.05, 0.006, x, H - 0.006, s * 0.208), N)); // hooked under the rim
  return merged(parts);
}

/** A house brick, 215 by 65 by 102.5 mm, lying flat at the origin: put on a lid against the wind. One geometry for `wheelieBinMaterial`. */
export function binBrick(): THREE.BufferGeometry {
  return merged([binPart(boxAt(0.215, 0.065, 0.1025, 0, 0.0325, 0), (x, y) => mix(tone('#7e3d2a'), tone('#a85a3e'), y / 0.065 * 0.6 + (x > 0 ? 0.2 : 0)))]);
}

/** Merges parts made by `binPart`, every one with a position, a normal, a texture and a colour. */
function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const take = (name: string, size: number): void => {
    const total = parts.reduce((n, p) => n + p.getAttribute('position').count, 0);
    const arr = new Float32Array(total * size);
    let at = 0;
    for (const p of parts) {
      const a = p.getAttribute(name);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) arr[(at + i) * size + k] = a.getComponent(i, k);
      at += a.count;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  };
  for (const p of parts) if (!p.getAttribute('normal')) p.computeVertexNormals();
  take('position', 3);
  take('normal', 3);
  take('uv', 2);
  take('color', 3);
  return out;
}

/** A box whose +z face takes the second material and every other face the first: two draw calls, not six (the +z face is built as -z and turned). */
function facedBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d).rotateY(Math.PI);
  geo.clearGroups();
  geo.addGroup(0, 30, 0);
  geo.addGroup(30, 6, 1);
  return geo;
}

/**
 * A faced box with more parts in its first material merged in, still two draw calls (#1481): the parts' triangles go in before the box's +z face,
 * so the first material's run is one group and the face the second. The box must come from `facedBox`, its face at indices 30 to 35.
 */
function facedWith(box: THREE.BufferGeometry, parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const all: THREE.BufferGeometry | null = mergeGeometries([box, ...parts].map((geo) => { const c = geo.clone(); c.clearGroups(); return c; }));
  if (!all || !all.index) throw new TypeError('facedWith: the box (from facedBox) and its parts must all be indexed, with the same attributes');
  const index = Array.from(all.index.array);
  all.setIndex([...index.slice(0, 30), ...index.slice(36), ...index.slice(30, 36)]);
  all.clearGroups();
  all.addGroup(0, index.length - 6, 0);
  all.addGroup(index.length - 6, 6, 1);
  return all;
}

/**
 * A timber board `w` by `h` by `d` in its two materials' parts, for a builder that gathers its parts by material (one mesh of two materials is `facedWith`):
 * `face`, its +z face, the whole of a picture to it, and `bare`, its back and edges, `tile` m of timber across the grain and along it, the grain running across the board.
 */
export function paintedBoard(w: number, h: number, d: number, tile: readonly [number, number]): { face: THREE.BufferGeometry, bare: THREE.BufferGeometry } {
  const bare = worldBox(h, w, d, ...tile);
  bare.setIndex(Array.from(bare.index?.array ?? []).filter((_, i) => i < 24 || i >= 30)); // without its +z face
  bare.clearGroups();
  return { face: new THREE.PlaneGeometry(w, h).translate(0, 0, d / 2), bare: bare.rotateZ(Math.PI / 2) };
}

/** Where on the letter box things stand, in metres from the foot of its plate (#1481): the body's foot and top, the flap's hinge and the lock. */
const LB = { foot: 0.04, top: 0.38, hinge: 0.355, flap: 0.065, lock: 0.14, post: 0.25, doorTop: 0.22, doorFoot: 0.055 };

/**
 * A private letter box's face (#1481), the box's front as one tile (0.3 by 0.34 m): its dark paint mottled, the shadow of the slot round the flap,
 * POST in small white letters, the door's seam, and rust run down from the flap's hinge and its lip.
 */
function letterBoxFace(random: () => number, paint: string): Texture {
  return canvasTexture(192, 218, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const row = (y: number): number => ((LB.top - y) / (LB.top - LB.foot)) * h; // a height on the box to a row of the face
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { // the paint's mottling, soft-edged so it never reads as blocks: brushed over more than once, faded where the sun reaches
      const x = random() * w;
      const y = random() * h;
      const r = 4 + random() * 18;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = random() < 0.5 ? '0,0,0' : '255,255,255';
      g.addColorStop(0, `rgba(${c},${0.06 + random() * 0.08})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; // the slot's shadow, showing round the flap
    ctx.fillRect(w * 0.1, row(LB.hinge - 0.004), w * 0.8, row(LB.hinge - LB.flap - 0.008) - row(LB.hinge - 0.004));
    const streak = (x: number, top: number, len: number, wide: number, a: number): void => { // rust run down the paint, narrowing as it goes
      const g = ctx.createLinearGradient(0, top, 0, top + len);
      g.addColorStop(0, `rgba(122,60,24,${a})`);
      g.addColorStop(1, 'rgba(122,60,24,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - wide / 2, top);
      ctx.lineTo(x + wide / 2, top);
      ctx.lineTo(x + wide * 0.15, top + len);
      ctx.lineTo(x - wide * 0.15, top + len);
      ctx.fill();
    };
    for (const x of [w * 0.073, w * 0.927]) { // from the hinge's knuckles at the flap's ends, where the pin has rusted
      for (let i = 0; i < 3; i++) streak(x + (random() - 0.5) * 12, row(LB.hinge) - 3, 60 + random() * 100, 4 + random() * 7, 0.55 + random() * 0.35);
    }
    for (let i = 0; i < 5; i++) streak(w * (0.15 + random() * 0.7), row(LB.hinge - LB.flap), 20 + random() * 60, 2 + random() * 5, 0.3 + random() * 0.35); // off the flap's lip
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; // the door's seam, with the light catching its upper lip
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.07, row(LB.doorTop), w * 0.86, row(LB.doorFoot) - row(LB.doorTop));
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(w * 0.07 + 2, row(LB.doorTop) + 2, w * 0.86 - 4, row(LB.doorFoot) - row(LB.doorTop) - 4);
    ctx.fillStyle = '#f1efe6';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POST', w / 2, row(LB.post));
    for (let i = 0; i < 40; i++) { // the white worn through in flecks, so it was painted on
      ctx.fillStyle = `rgba(33,57,43,${0.4 + random() * 0.4})`;
      ctx.fillRect(w * 0.3 + random() * w * 0.4, row(LB.post) - 12 + random() * 24, 1 + random() * 2, 1 + random() * 2);
    }
  });
}

/**
 * A private letter box (#1481), as a farm has on its gatepost rather than the Royal Mail's: a dark green steel box 0.3 m wide, 0.34 m tall and
 * 0.16 m deep under a lid with a drip edge, a flap hung over its slot on a pin, a lock in its door, on a black plate bolted to whatever it is fixed
 * to. Its back is at z 0 on that face and its front +z; y 0 is the plate's foot. Three materials of its own, in three draw calls: the body with its lid and
 * flap, its painted face, and the black parts (the hinge rusted in their vertex colours).
 */
export function letterBox(random: () => number, paint = '#21392b'): THREE.Group {
  const g = new THREE.Group();
  g.name = 'letterBox';
  const steel = new THREE.MeshStandardMaterial({ map: paintedSteelTexture(random, paint, 0.3), roughness: 0.6, metalness: 0.25 });
  const face = new THREE.MeshStandardMaterial({ map: letterBoxFace(random, paint), roughness: 0.6, metalness: 0.25 });
  const black = new THREE.MeshStandardMaterial({ map: paintedSteelTexture(random, '#6b625a', 0.8), roughness: 0.7, metalness: 0.4, vertexColors: true });
  const at = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry => {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z);
    return geo.applyMatrix4(m);
  };
  const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], name: string): THREE.Mesh => {
    const o = new THREE.Mesh(geo, m);
    o.name = name;
    g.add(o);
    return o;
  };
  const h = LB.top - LB.foot;
  add(facedWith(at(facedBox(0.3, h, 0.16), 0, LB.foot + h / 2, 0.086), [
    at(new THREE.BoxGeometry(0.33, 0.024, 0.18), 0, LB.top + 0.01, 0.1), // the lid, overhanging the front and the sides
    at(new THREE.BoxGeometry(0.34, 0.03, 0.01), 0, LB.top + 0.003, 0.195), // its drip edge
    // the flap, hanging a little open at its foot, as a flap does that has been pushed a thousand times
    at(at(new THREE.BoxGeometry(0.23, LB.flap, 0.008), 0, -LB.flap / 2, 0.004), 0, LB.hinge, 0.166, -0.08),
  ]), [steel, face], 'letterBoxBody');
  const tint = (geo: THREE.BufferGeometry, c: [number, number, number]): THREE.BufferGeometry => {
    const flat = geo.toNonIndexed();
    flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.attributes.position.count }, () => c).flat(), 3));
    return flat;
  };
  const iron: [number, number, number] = [0.34, 0.33, 0.32]; // the black paint, over the worn steel's texture
  const rust: [number, number, number] = [0.95, 0.6, 0.4];
  const bolts = [-1, 1].flatMap((s) => [0.03, 0.412].map((y) => tint(at(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8), s * 0.16, y, 0.01, Math.PI / 2), iron)));
  add(mergeGeometries([
    tint(at(new THREE.BoxGeometry(0.34, 0.42, 0.008), 0, 0.21, 0.004), iron), // the plate
    tint(at(new THREE.CylinderGeometry(0.007, 0.007, 0.27, 8), 0, LB.hinge, 0.176, 0, Math.PI / 2), rust), // the flap's hinge pin, rusted
    ...[-1, 1].map((s) => tint(at(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 10), s * 0.128, LB.hinge, 0.174, 0, Math.PI / 2), rust)), // its knuckles
    tint(at(new THREE.CylinderGeometry(0.013, 0.013, 0.014, 12), 0.1, LB.lock, 0.171, Math.PI / 2), iron), // the door's lock
    ...bolts,
  ]), black, 'letterBoxIron');
  return g;
}

/**
 * A name board's painted face (#1481): `text` in one line of cream letters as tall as the panel takes, drawn narrower where the name is long so
 * it fills the width, on dark green with the brush's streaks and a thin cream line inset round it. The panel is `w` by `h` m.
 */
function nameBoardFace(random: () => number, text: string, w: number, h: number): Texture {
  return canvasTexture(1024, Math.round((1024 * h) / w), (ctx: CanvasRenderingContext2D, cw: number, ch: number) => {
    ctx.fillStyle = '#143020';
    ctx.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 160; i++) { // the brush's streaks along the board
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${0.02 + random() * 0.04})`;
      ctx.fillRect(random() * cw, random() * ch, 40 + random() * 200, 1 + random() * 2);
    }
    for (let i = 0; i < 70; i++) { // the paint's mottling, where it was touched up and where the weather has had it
      const x = random() * cw;
      const y = random() * ch;
      const r = 12 + random() * 46;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = random() < 0.55 ? '255,255,255' : '0,0,0';
      g.addColorStop(0, `rgba(${c},0.07)`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const chalk = ctx.createLinearGradient(0, ch * 0.55, 0, ch); // chalked paler towards its foot, where the rain runs off
    chalk.addColorStop(0, 'rgba(210,220,200,0)');
    chalk.addColorStop(1, 'rgba(210,220,200,0.16)');
    ctx.fillStyle = chalk;
    ctx.fillRect(0, ch * 0.55, cw, ch * 0.45);
    ctx.strokeStyle = '#e6dcb8';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, cw - 20, ch - 20);
    const size = Math.round(ch * 0.9); // a bold sans's capitals are about 0.72 of its size: about 0.31 m on a 0.48 m panel
    ctx.font = `bold ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const squeeze = Math.min(1, (cw - 56) / Math.max(1, ctx.measureText(text).width));
    ctx.save();
    ctx.translate(cw / 2, ch / 2 + size * 0.36); // the capitals' middle on the panel's
    ctx.scale(squeeze, 1);
    ctx.fillStyle = '#f6f0da';
    ctx.fillText(text, 0, 0);
    ctx.restore();
    for (let i = 0; i < 260; i++) { // the cream worn through to the green in flecks, and grimed, so the letters are painted, not stuck on
      ctx.fillStyle = random() < 0.6 ? `rgba(20,48,32,${0.3 + random() * 0.4})` : `rgba(60,52,40,${0.08 + random() * 0.1})`;
      ctx.fillRect(random() * cw, ch * 0.12 + random() * ch * 0.76, 1 + random() * 4, 1 + random() * 3);
    }
  });
}

/**
 * A farm's name board for a wall (#1481, the neighbour's the first): `text` in one line of cream letters on a dark green painted panel, raised on a
 * bare timber backing board screwed to the stone at its corners, so only its face is painted and the back against the wall is plain timber.
 * `w` by `h` m; `timber` and `edge` are the place's own bare timber and dark paint for the back and the panel's edges, where it has them (#1514). In its own frame: the back at z 0 (a few millimetres into the wall), the painted face +z, its middle at y 0.
 */
export function nameBoard(random: () => number, { text, w, h, timber, edge: paint }: { text: string, w: number, h: number, timber?: THREE.Material, edge?: THREE.Material }): THREE.Group {
  const g = new THREE.Group();
  g.name = 'nameBoard';
  const bare = timber ?? new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [128, 120, 108]), roughness: 0.92 });
  const edge = paint ?? new THREE.MeshStandardMaterial({ map: timberTexture(random, 'painted', '#24402e'), roughness: 0.7 });
  const painted = new THREE.MeshStandardMaterial({
    map: nameBoardFace(random, text, w - 0.08, h - 0.08),
    roughness: 0.7,
  });
  const back = new THREE.Mesh(plank(h, w, 0.03).rotateZ(Math.PI / 2), bare); // laid on its side, so its grain runs along the board
  back.name = 'nameBoardBack';
  back.position.z = 0.012;
  // The screws' heads, painted over with the panel's edges when it went up, merged into the panel so the board is three draw calls.
  const screws = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => new THREE.CylinderGeometry(0.011, 0.011, 0.012, 8)
    .applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(sx * (w / 2 - 0.02), sy * (h / 2 - 0.02), 0))));
  const face = new THREE.Mesh(facedWith(facedBox(w - 0.08, h - 0.08, 0.016), screws), [edge, painted]);
  face.name = 'nameBoardFace';
  face.position.z = 0.03;
  g.add(back, face);
  return g;
}

let castings: { iron: THREE.MeshStandardMaterial, glass: THREE.MeshStandardMaterial } | null = null;
/** The two materials of the street's castings (#1546): everything but the lanterns' panes in `iron`, off their one sheet, and the panes in `glass`. */
export function castingMaterials(): { iron: THREE.MeshStandardMaterial, glass: THREE.MeshStandardMaterial } {
  if (castings) return castings;
  const rough = castingsRough();
  rough.colorSpace = THREE.NoColorSpace; // a measure, not a colour
  const iron = new THREE.MeshStandardMaterial({ map: castingsTexture(), roughnessMap: rough, roughness: 1, metalness: 0.08, emissive: 0xffffff, emissiveMap: castingsLit(), emissiveIntensity: 0 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xc9d6d2, transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide, emissive: 0xffd08a, emissiveIntensity: 0 });
  iron.name = 'street castings';
  glass.name = 'lantern glass';
  castings = { iron, glass };
  return castings;
}

/** Lights the street's lanterns, `lit` 0 to 1: the lamp and the white enamel round it, and the panes, which haze with it. No light is cast. */
export function lightLanterns(lit: number): void {
  const { iron, glass } = castingMaterials();
  iron.emissiveIntensity = lit * 1.5;
  glass.emissiveIntensity = lit * 0.9;
  glass.opacity = 0.2 + lit * 0.16;
}

/** A piece of the street's castings as a mesh by its name; `userData.noShadow` marks one that throws none for whoever turns the shadows on. */
function casting(name: string, geo: THREE.BufferGeometry, material = castingMaterials().iron, noShadow = false): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.name = name;
  if (noShadow) m.userData.noShadow = true;
  return m;
}
/** A thing made in two, its fine parts throwing no shadow. */
function inTwo(name: string, { body, fine }: InTwo): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.add(casting(`${name}Body`, body), casting(`${name}Fine`, fine, undefined, true));
  return g;
}

/** A British pillar box (#1546), 1.6 m tall and 0.4 m across on a black plinth, its slot and collection plate +z and POST OFFICE and a crown cast on its door. It stands on y 0 and goes 15 cm into it. */
export function pillarBox(): THREE.Group {
  return inTwo('pillarBox', pillarBoxGeometry());
}

let post: { iron: InTwo, glass: THREE.BufferGeometry } | null = null;
/** A cast iron street lamp (#1546), 4.3 m tall, its lantern hung 0.9 m out towards +z, with its `number` (1 to 24) on a plate. Every post shares one geometry but for the number. */
export function streetLamp(number: number): THREE.Group {
  post ??= { iron: streetLampGeometry(), glass: lampGlassGeometry() };
  const g = inTwo('streetLamp', post.iron);
  g.add(casting('lampNumber', lampNumberGeometry(number), undefined, true), casting('lampGlass', post.glass, castingMaterials().glass, true));
  return g;
}

/** A street bench (#1546), 1.8 m long with cast iron ends and nine slats of weathered hardwood bolted through them, its seat 0.44 m up and facing +z: turned and placed by whoever stands it. */
export function streetBench(): THREE.Group {
  return inTwo('streetBench', streetBenchGeometry());
}

/** `geo`'s own uvs, 0 to 1 over each face, laid on a patch of the bus stops' sheet. Indexed or not, it comes back without an index, to join the others. */
export function onBusSheet(geo: THREE.BufferGeometry, patch: Patch = BUS_PATCHES.steel): THREE.BufferGeometry {
  const out = geo.index ? geo.toNonIndexed() : geo;
  const uv = out.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...onSheet(patch, BUS_SHEET, uv.getX(i), uv.getY(i)));
  return out;
}

/** A steel plate `w` by `h` with its corners rounded, 5 mm thick, `patches` down its height on both of its faces, the right way round on each. */
function letteredPlate(w: number, h: number, panels: ReadonlyArray<{ patch: Patch, h: number }>): THREE.BufferGeometry[] {
  const r = 0.018;
  const [x, y] = [w / 2, h / 2];
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false)
    .lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  const core = new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -0.0025);
  const uv = core.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.5);
  const out = [onBusSheet(core)];
  let top = y;
  for (const { patch, h: high } of panels) {
    for (const turn of [0, Math.PI]) out.push(onBusSheet(new THREE.PlaneGeometry(w - 0.012, high - 0.006).translate(0, top - high / 2, 0.0065).rotateY(turn), patch));
    top -= high;
  }
  return out;
}

/**
 * A bus stop's flag (diagram 970) on its own post by the kerb: a capped galvanised post, the plate held out from it to -x by two clips, lettered on both faces, with the stop's name on a panel
 * under it, and with `times` a timetable in a case on the post. Its face looks along +z, at the traffic that stops there, and its foot is in the ground at y 0.
 */
export function busStopFlag(name: 'village' | 'road' = 'village', { times = false }: { times?: boolean } = {}): THREE.Group {
  const { w, h, name: under, foot, post: r, high, out } = FLAG;
  const geos: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, patch?: Patch): void => void geos.push(onBusSheet(geo, patch).translate(x, y, z));
  add(new THREE.CylinderGeometry(r, r, high + 0.35, 14, 1, true), 0, (high - 0.35) / 2, 0);
  add(new THREE.CylinderGeometry(r * 0.55, r + 0.005, 0.03, 14), 0, high + 0.014, 0);
  add(new THREE.CylinderGeometry(r + 0.012, r + 0.018, 0.4, 14), 0, 0.02, 0); // the sleeve it is socketed in
  const all = h + under;
  const plate = letteredPlate(w, all, [{ patch: BUS_PATCHES.stop, h }, { patch: BUS_PATCHES[name], h: under }]).map((g) => g.translate(-out - w / 2, foot + all / 2, 0));
  add(new THREE.BoxGeometry(0.022, all + 0.02, 0.026), -out - 0.006, foot + all / 2, 0); // the channel down the plate's edge
  for (const y of [foot + 0.07, foot + all - 0.07]) {
    add(new THREE.CylinderGeometry(r + 0.007, r + 0.007, 0.036, 14), 0, y, 0);
    add(new THREE.BoxGeometry(0.03, 0.03, 0.036), -out + 0.006, y, 0);
    for (const side of [-1, 1]) add(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6).rotateX(Math.PI / 2), -out + 0.006, y, side * 0.024);
  }
  if (times) {
    const z = r + 0.028;
    add(new THREE.BoxGeometry(0.35, 0.48, 0.034), 0, 1.45, z);
    add(new THREE.PlaneGeometry(0.31, 0.44), 0, 1.45, z + 0.0195, BUS_PATCHES.times);
    for (const y of [1.3, 1.6]) add(new THREE.CylinderGeometry(r + 0.007, r + 0.007, 0.036, 14), 0, y, 0);
  }
  const parts = [['busStopFlag', geos], ['busStopPlate', plate]] as const;
  return new THREE.Group().add(...parts.map(([part, list]) => {
    const mesh = new THREE.Mesh(mergeGeometries([...list]), busStopSheet());
    mesh.name = part;
    return mesh;
  }));
}

/** What the street furniture kit holds (#1474, catalogue.ts). */
export const KIT: Kit = {
  name: 'Street furniture',
  about: 'Wheelie bins and recycling boxes, in one material with their colours in the vertices, a private letter box and a name board for a wall, and a village street\'s castings in one material: a pillar box, a lamp post and a bench. And a bus stop flag',
  pieces: [
    { name: 'wheelieBin', about: 'A moulded wheelie bin with its lid, handle, wheels and painted number, the handle side +z', takes: 'colours of its body, lid and dirt, its house number', sample: () => sampleMesh(wheelieBin({ body: '#3d7f45', lid: '#2f6a37' }), wheelieBinMaterial()) },
    { name: 'recyclingBox', about: 'A kerbside recycling box with its rim, what is in it and a net over it', takes: 'colours of the box and its net, random', sample: () => sampleMesh(recyclingBox({ box: '#2a64c0', net: '#2c4a2a' }, streamFor('kitSample')), wheelieBinMaterial()) },
    { name: 'letterBox', about: 'A private letter box for a gatepost or a post: dark green steel, a lid, a flap over its slot, POST in white, rust at the hinge, on a black plate, the face +z', takes: 'random, its paint', sample: () => letterBox(streamFor('kitSample')) },
    { name: 'nameBoard', about: 'A farm\'s name board for a wall: cream letters on a raised dark green panel, a bare timber backing board screwed at its corners, the face +z', takes: 'random, its name, its size, a place\'s own timber and paint for the back and edges', sample: () => nameBoard(streamFor('kitSample'), { text: 'LOW HOLLINS', w: 1.8, h: 0.56 }) },
    { name: 'binBrick', about: 'A brick to lie on a bin\'s lid against the wind', takes: 'nothing', sample: () => sampleMesh(binBrick(), wheelieBinMaterial()) },
    { name: 'binTexture', about: 'A wheelie bin\'s ribbed side in greyscale with a painted house number, tinted by its material or its vertices', takes: 'random', sample: () => texturePanel(binTexture(streamFor('kitSample')), 0.5, 0.5) },
    { name: 'wheelieBinMaterial', about: 'The one material every bin and box is drawn in', takes: 'nothing', sample: () => materialBall(wheelieBinMaterial()) },
    { name: 'pillarBox', about: 'A British pillar box: a black plinth, a red body, a domed cap with a fluted lip, a hooded slot, an enamel collection plate, and a crown and POST OFFICE in relief on its door, the slot +z', takes: 'nothing', sample: pillarBox },
    { name: 'streetLamp', about: 'A cast iron street lamp: a fluted foot with a door, collars and a ladder bar, a scrolled bracket and a glazed lantern hung from it towards +z, its number on a plate', takes: 'its number, 1 to 24', sample: () => streetLamp(7) },
    { name: 'busStopFlag', about: 'A bus stop flag (diagram 970) on its own post: the plate held out to -x on clips, lettered on both faces, the stop\'s name under it, its face +z', takes: 'its name, village or road, { times } for a timetable on the post', sample: () => busStopFlag('village', { times: true }) },
    { name: 'streetBench', about: 'A street bench with cast iron ends and weathered slats bolted through them, its seat facing +z', takes: 'nothing', sample: streetBench },
  ],
  helpers: {
    paintedBoard: 'a timber board painted on its front only, its face and the rest of it apart, for a builder that gathers by material',
    binPart: 'colours and textures a geometry for the shared material, for a place that adds its own bits to a stand of bins',
    onBusSheet: 'lays a geometry\'s uvs on a patch of the bus stops\' sheet, for the shelter\'s own lettered boards',
    castingMaterials: 'the two materials the street\'s castings and their panes are drawn in, for whoever lights or tests them',
    lightLanterns: 'lights the lanterns after dark, for the village\'s night',
  },
};
