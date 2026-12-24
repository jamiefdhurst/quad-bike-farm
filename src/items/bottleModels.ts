import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { decalMesh } from '../vehicle/detail/decals.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { mouldedPlasticMaterial } from '../world/kits/workshop.ts';

// The four bottles' looks (#246): each its own shape and colour rather than one bottle in four sizes. Each is a moulded plastic bottle: a body
// with rounded, bevelled edges (real edges the light picks out, rather than grime painted into the colour), a shoulder up to the neck, a ribbed cap,
// a mould line down each side, and a printed label on a flat panel 1 mm off the front face: a made-up maker's name, what it is, a stripe and
// small print. Never a real maker's name. Built standing on y = 0, the label facing +z.

const MAKER = 'WENLOW'; // made up: no real oil company or motor factor has this name

/** One bottle's look (see BOTTLE_LOOKS). */
export interface BottleLook {
  w: number;
  d: number;
  h: number;
  r: number;
  shoulder: number;
  neck: number;
  capH: number;
  plastic: string;
  cap: string;
  band: string;
  ink: string;
  words: string[];
  sub: string;
  window?: boolean;
  handle?: boolean;
  clear?: boolean;
  worn?: boolean; // a dent knocked into a back corner, a drip of oil down the front from the cap and its hazard label on the back (#1411)
}

/**
 * Each bottle: `w` across, `d` front to back and `h` the body's height (metres), `r` the corner radius, `neck` the neck's radius and `capH`
 * the cap's height, the plastic, label and cap colours, the label's words, and anything of its own (`handle`, `window`, `clear`).
 */
export const BOTTLE_LOOKS: Record<string, BottleLook> = {
  // A tall cream litre of two-stroke oil with a blue label and a see-through strip up the side to read the level by.
  oilBottle: { w: 0.11, d: 0.068, h: 0.235, r: 0.014, shoulder: 0.04, neck: 0.017, capH: 0.026, plastic: '#e8e2c8', cap: '#d6d0b8', band: '#1f4fa0', ink: '#ffffff', words: ['2T OIL'], sub: 'TWO-STROKE · 1 LITRE', window: true, worn: true },
  // A translucent blue-green jug of coolant with a handle moulded into its back corner.
  coolantBottle: { w: 0.15, d: 0.095, h: 0.22, r: 0.02, shoulder: 0.045, neck: 0.02, capH: 0.026, plastic: '#3fb3a0', cap: '#f2f0e6', band: '#f4f2ea', ink: '#0d5e6e', words: ['ANTIFREEZE', 'COOLANT'], sub: 'READY MIXED · 2 LITRES', handle: true, clear: true },
  // A squat yellow bottle of diesel anti-gel with a black cap.
  antiGelBottle: { w: 0.12, d: 0.075, h: 0.14, r: 0.016, shoulder: 0.03, neck: 0.018, capH: 0.03, plastic: '#e8c21c', cap: '#161616', band: '#1a1a1a', ink: '#f2cf2a', words: ['DIESEL ANTI-GEL', '-20°C'], sub: 'TREATS 250 LITRES' },
  // A small red bottle of plug-saver.
  plugAdditive: { w: 0.07, d: 0.045, h: 0.11, r: 0.01, shoulder: 0.022, neck: 0.012, capH: 0.02, plastic: '#c3261c', cap: '#f0ede4', band: '#f0ede4', ink: '#a81c14', words: ['PLUG SAVER'], sub: '2-STROKE · 100 ML' },
};

function roundedRect(w: number, d: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -d / 2);
  s.lineTo(w / 2 - r, -d / 2);
  s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  s.lineTo(w / 2, d / 2 - r);
  s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  s.lineTo(-w / 2 + r, d / 2);
  s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  s.lineTo(-w / 2, -d / 2 + r);
  s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  return s;
}

/** The label: the maker in small capitals, a coloured band with what it is, a stripe under it and lines of small print. Null with no DOM. */
function labelTexture(look: BottleLook): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null; // unit tests build the bottles with no DOM
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the bottle label has no 2D canvas');
  ctx.fillStyle = look.band;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = look.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(MAKER, 128, 30);
  ctx.fillRect(20, 50, 216, 4);
  const big = look.words.length > 1 ? 34 : 46;
  look.words.forEach((word, i) => {
    let size = big;
    ctx.font = `bold ${size}px sans-serif`;
    while (ctx.measureText?.(word)?.width > 236 && size > 14) ctx.font = `bold ${(size -= 2)}px sans-serif`;
    ctx.fillText(word, 128, 100 + i * (big + 6) - (look.words.length - 1) * 18);
  });
  // The stripe: a band of the plastic's colour across the label, so each bottle reads as itself from across the barn.
  ctx.fillStyle = look.plastic;
  ctx.fillRect(0, 168, 256, 14);
  ctx.fillStyle = look.ink;
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(look.sub, 128, 198);
  // Small print: too small to read, as on a real bottle.
  ctx.globalAlpha = 0.7;
  for (let y = 216; y < 248; y += 7) ctx.fillRect(24, y, 208 - ((y * 37) % 60), 2);
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The see-through strip up the oil bottle's side, with its marks every 100 ml. */
function windowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('the oil bottle\'s window has no 2D canvas');
  ctx.fillStyle = '#5a4a22';
  ctx.fillRect(0, 0, 32, 128);
  ctx.fillStyle = '#a8862e'; // the oil inside, up to about three-quarters
  ctx.fillRect(0, 34, 32, 94);
  ctx.fillStyle = '#f4f0e0';
  for (let i = 0; i < 10; i++) ctx.fillRect(0, 8 + i * 12, i % 5 === 0 ? 20 : 12, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * A run of oil down a surface (#1411): a flat bead along `path` (each point with the surface's outward normal there), `wide` across at its start
 * narrowing to `narrow`, a hair off the surface at its edges and swelling a little along its middle, so it reads as a wet streak, not a cord.
 */
export function oilRunGeometry(path: ReadonlyArray<readonly [THREE.Vector3, THREE.Vector3]>, wide: number, narrow: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const last = path.length - 1;
  path.forEach(([p, n], i) => {
    tangent.subVectors(path[Math.min(last, i + 1)][0], path[Math.max(0, i - 1)][0]).normalize();
    side.crossVectors(tangent, n).normalize();
    const half = ((wide + (narrow - wide) * (i / last)) / 2) * (1 + 0.14 * Math.sin(i * 1.9));
    for (const [across, lift] of [[-1, 0.0003], [0, 0.0003 + half * 0.32], [1, 0.0003]]) {
      pos.push(p.x + n.x * lift + side.x * across * half, p.y + n.y * lift + side.y * across * half, p.z + n.z * lift + side.z * across * half);
    }
    if (i > 0) {
      const a = (i - 1) * 3;
      const b = i * 3;
      index.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); // none drawn, but a merge wants one
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/**
 * A dent knocked into the body's back left corner, a third of the way up: the corner pushed in towards the bottle's middle, deepest at its
 * centre and easing out over 3 cm, as a bottle dropped on its corner keeps. Smooth-shaded again after, apart from the hard edges.
 */
function dent(body: THREE.ExtrudeGeometry, look: BottleLook): void {
  const centre = new THREE.Vector3(-look.w / 2 + look.r * 0.29, (look.h - look.shoulder) * 0.38, -look.d / 2 + look.r * 0.29);
  const pos = body.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 1 - v.distanceTo(centre) / 0.034;
    if (k <= 0) continue;
    const toAxis = new THREE.Vector3(-v.x, 0, -v.z).normalize();
    v.addScaledVector(toAxis, 0.011 * k * k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  body.deleteAttribute('normal');
  const smooth = mergeVertices(body, 1e-5);
  smooth.computeVertexNormals();
  body.setIndex(smooth.getIndex());
  for (const name of ['position', 'normal', 'uv']) body.setAttribute(name, smooth.getAttribute(name));
}

/** One bottle's model, by its name (a key of BOTTLE_LOOKS), named so: what the trailer, the beds and the held view know it by. */
export function buildBottleModel(name: string): THREE.Group {
  const look = BOTTLE_LOOKS[name];
  const g = new THREE.Group();
  g.name = name;
  const bevel = Math.min(0.006, look.r * 0.5);
  const plastic = new THREE.MeshStandardMaterial({
    color: look.plastic,
    roughness: look.clear ? 0.3 : 0.5,
    ...(look.clear ? { transparent: true, opacity: 0.82 } : {}),
  });
  const capMat = new THREE.MeshStandardMaterial({ color: look.cap, roughness: 0.55 });
  const seam = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.plastic).multiplyScalar(0.82), roughness: 0.5 });

  // The body: a rounded oblong pushed up, its top and bottom edges bevelled.
  const bodyH = look.h - look.shoulder;
  const body = new THREE.ExtrudeGeometry(roundedRect(look.w - 2 * bevel, look.d - 2 * bevel, look.r), {
    depth: bodyH - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: look.worn ? 8 : 4,
    steps: look.worn ? 14 : 1,
  });
  body.rotateX(-Math.PI / 2);
  body.translate(0, bevel, 0);
  if (look.worn) dent(body, look);
  const worn = look.worn ? mouldedPlasticMaterial(look.plastic) : plastic; // the worn one scuffed and grimed low down, shoulder and all
  g.add(new THREE.Mesh(body, worn));
  // The shoulder, tapering from the body's oblong to the round neck.
  const shoulder = new THREE.CylinderGeometry(0.5, 1, look.shoulder, 20, 1);
  shoulder.scale(look.w / 2 - bevel * 0.5, 1, look.d / 2 - bevel * 0.5);
  shoulder.translate(0, bodyH + look.shoulder / 2 - 0.002, 0);
  g.add(new THREE.Mesh(shoulder, worn));
  const neckTop = look.h + 0.012;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(look.neck, look.neck * 1.1, 0.016, 16), worn);
  neck.position.y = look.h + 0.004;
  g.add(neck);
  // The cap: ribbed round its side (flat-shaded facets), a lip at its foot and a flat top.
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(look.neck * 1.25, look.neck * 1.3, look.capH, 18), new THREE.MeshStandardMaterial({ color: look.cap, roughness: 0.55, flatShading: true }));
  cap.position.y = neckTop - 0.004 + look.capH / 2;
  g.add(cap);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(look.neck * 1.32, 0.0025, 6, 18), look.worn ? cap.material : capMat);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = neckTop - 0.003;
  g.add(lip);

  // The mould line down each side, where the two halves of the mould met: a hair proud of the surface.
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.0016, bodyH - 2 * bevel - 0.004, 0.0024), look.worn ? worn : seam);
    line.position.set(side * (look.w / 2 + 0.0004), bodyH / 2, 0); // 1.2 mm proud, its inner face sunk in the body
    g.add(line);
  }

  // The label: a flat panel 1 mm off the front face, a little short of the edges.
  const lw = look.w - 2 * look.r - 0.004;
  const lh = Math.min(bodyH * 0.72, lw * 1.25);
  const printed = labelTexture(look);
  const labelMat = new THREE.MeshStandardMaterial({ color: printed ? '#ffffff' : look.band, map: printed, roughness: 0.6 });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), labelMat);
  label.position.set(0, bodyH * 0.48, look.d / 2 + 0.001);
  label.name = 'label';
  g.add(label);
  // And a narrow back label with the small print, so it isn't bare from behind.
  // (The worn oil bottle's back label is its hazard label, printed in the decal kit.)
  const back = look.worn
    ? decalMesh('warning', { text: 'CAUTION|Harmful if swallowed|Keep out of reach of children|Dispose of safely' }, { width: lw * 0.9, name: 'backLabel' })
    : new THREE.Mesh(new THREE.PlaneGeometry(lw * 0.9, lh * 0.6), new THREE.MeshStandardMaterial({ color: look.band, roughness: 0.6 }));
  back.position.set(0, bodyH * 0.45, -look.d / 2 - 0.001);
  back.rotation.y = Math.PI;
  g.add(back);
  if (look.worn) {
    // Oil run from under the cap: a flat wet streak down the shoulder, over the edge and down the front above the label, ending in a drop.
    const oil = paletteMaterial('glass', { colour: '#5c3a0c' }); // dark glossy oil, the plastic a shade through it
    const half = look.d / 2 - bevel * 0.5;
    const shoulderN = new THREE.Vector3(0, (half * 0.5) / look.shoulder, 1).normalize();
    const front = new THREE.Vector3(0, 0, 1);
    const end = bodyH * 0.74;
    const path: Array<[THREE.Vector3, THREE.Vector3]> = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      path.push([new THREE.Vector3(0.006 + 0.002 * t, bodyH + look.shoulder * (1 - t) - 0.002, half * (0.5 + 0.5 * t) + 0.0004), shoulderN]);
    }
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      path.push([new THREE.Vector3(0.008 + 0.0015 * Math.sin(t * 5), bodyH - 0.002 - (bodyH - 0.002 - end) * t, look.d / 2 + 0.0004), front]);
    }
    const run = new THREE.Mesh(oilRunGeometry(path, 0.0075, 0.0042), oil);
    run.name = 'oilBead';
    g.add(run);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 10, 8).scale(1, 1.35, 0.5), oil);
    drop.position.set(0.008 + 0.0015 * Math.sin(5), end - 0.003, look.d / 2 + 0.0008);
    g.add(drop);
  }

  if (look.window) {
    const marks = windowTexture();
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.016, bodyH * 0.7), new THREE.MeshStandardMaterial({ color: marks ? '#ffffff' : '#8a7032', map: marks, roughness: 0.3 }));
    strip.position.set(look.w / 2 + 0.001, bodyH * 0.5, look.d * 0.18);
    strip.rotation.y = Math.PI / 2;
    g.add(strip);
  }
  if (look.handle) {
    // A handle moulded into the back corner: an arch from the shoulder down the back, hollow inside.
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 8, 16, Math.PI), plastic);
    arc.rotation.y = Math.PI / 2;
    arc.position.set(look.w / 2 - 0.035, bodyH - 0.005, -look.d * 0.05);
    g.add(arc);
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}
