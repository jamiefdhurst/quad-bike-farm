// Street furniture (#1474): what stands at a road's edge or a house's back door and isn't the road's own. Begun with the wheelie bin, as the bin stand
// at the drive's end built the second set of bins after the neighbour's: the ribbed side they share (`binTexture`), one material for every bin and box
// (`wheelieBinMaterial`, its colours in the vertices, so a stand of bins is one draw call), a moulded wheelie bin and a recycling box with its net.
// The neighbour's bins by her front wall and the stand's at the drive's end are both the moulded bin, each with its own house number.

import * as THREE from 'three';
import { canvasTexture } from '../outbuildingProps.ts';
import { streamFor } from '../propStreams.ts';
import { sampleMesh, texturePanel, materialBall, type Kit } from './catalogue.ts';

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

/** What the street furniture kit holds (#1474, catalogue.ts). */
export const KIT: Kit = {
  name: 'Street furniture',
  about: 'Wheelie bins and recycling boxes, in one material with their colours in the vertices',
  pieces: [
    { name: 'wheelieBin', about: 'A moulded wheelie bin with its lid, handle, wheels and painted number, the handle side +z', takes: 'colours of its body, lid and dirt, its house number', sample: () => sampleMesh(wheelieBin({ body: '#3d7f45', lid: '#2f6a37' }), wheelieBinMaterial()) },
    { name: 'recyclingBox', about: 'A kerbside recycling box with its rim, what is in it and a net over it', takes: 'colours of the box and its net, random', sample: () => sampleMesh(recyclingBox({ box: '#2a64c0', net: '#2c4a2a' }, streamFor('kitSample')), wheelieBinMaterial()) },
    { name: 'binBrick', about: 'A brick to lie on a bin\'s lid against the wind', takes: 'nothing', sample: () => sampleMesh(binBrick(), wheelieBinMaterial()) },
    { name: 'binTexture', about: 'A wheelie bin\'s ribbed side in greyscale with a painted house number, tinted by its material or its vertices', takes: 'random', sample: () => texturePanel(binTexture(streamFor('kitSample')), 0.5, 0.5) },
    { name: 'wheelieBinMaterial', about: 'The one material every bin and box is drawn in', takes: 'nothing', sample: () => materialBall(wheelieBinMaterial()) },
  ],
  helpers: { binPart: 'colours and textures a geometry for the shared material, for a place that adds its own bits to a stand of bins' },
};
