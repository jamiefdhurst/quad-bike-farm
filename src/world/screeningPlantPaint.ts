// The Old Pit's screening plant's steel (#1594): its three pages of worn paint (kits/wornSteel.ts), the swatches its small bright things take their colour
// from, and the ways a piece is laid on them: `steel` for a box, `pole` for a round bar, `flat` for a plate of any four corners. Each takes its wear by its
// own size, so a long thin member isn't the same tile pulled along it.

import * as THREE from 'three';
import { canvasTexture } from './outbuildingProps.ts';
import { context2d } from '../core/pageElement.ts';
import { paintPage, sheet, type Page, type Rect } from './kits/wornSteel.ts';
import { boltsMesh } from './kits/fixings.ts';
import type { Parts } from './parts.ts';

type Random = () => number;
/** A point as [x, y, z]. */
export type P3 = readonly number[];

/** The plant's grey frames: the conveyors' sides in their bolted lengths, the legs, and plates. About 430 px to the metre. */
export const FRAME: Page = {
  w: 1024, h: 1024, trim: [150, 940, 874, 84], trimM: 2, bare: 0.84,
  parts: {
    sideA: [0, 0, 1024, 140], sideB: [0, 140, 1024, 140], sideC: [150, 280, 874, 140],
    legA: [0, 280, 74, 744], legB: [75, 280, 74, 744], plate: [150, 420, 300, 260], beam: [450, 420, 574, 130], beamB: [450, 550, 574, 130], small: [150, 680, 300, 260], flat: [450, 680, 574, 260],
  },
};

/** The faded blue of the machines: the hopper's outside, the crusher's body and the screen's. About 300 px to the metre. */
export const MACHINE: Page = {
  w: 3072, h: 1536, trim: [0, 1368, 3072, 168], trimM: 5, bare: 0.88,
  parts: {
    hopA: [0, 0, 1050, 540], hopB: [1050, 0, 1050, 540], hopC: [2100, 0, 900, 540], hopD: [0, 540, 900, 486], bodyA: [900, 540, 620, 486], bodyB: [1520, 540, 620, 486],
    bodyEnd: [2140, 540, 460, 486], screenEnd: [2600, 540, 472, 240], small: [2600, 780, 472, 246], screenA: [0, 1026, 1230, 216], screenB: [1230, 1026, 1230, 216], lid: [2460, 1026, 612, 342],
    beam: [0, 1242, 1230, 126], beamB: [1230, 1242, 1230, 126],
  },
};

/** The generator's green canopy. About 400 px to the metre. */
export const CANOPY: Page = {
  w: 1024, h: 1344, trim: [0, 1280, 1024, 64], trimM: 2.4, bare: 0.82,
  parts: {
    sideA: [0, 0, 1024, 330], sideB: [0, 330, 1024, 330], end: [0, 660, 330, 300], roof: [330, 660, 400, 300], doorA: [730, 660, 294, 300], doorB: [0, 970, 294, 300], doorC: [310, 970, 294, 300],
  },
};

/** The swatches of `bitsTexture`, left to right. */
export const BITS = ['red', 'copper', 'brown', 'blue', 'green', 'yellow', 'hole', 'black'] as const;
export type Bit = (typeof BITS)[number];
const BIT_COLOURS: Record<Bit, string> = { red: '#8a2c20', copper: '#8f5f3e', brown: '#5c4434', blue: '#42566a', green: '#6a7044', yellow: '#b39a45', hole: '#15130f', black: '#24231f' };

/** The colours of the small bright things (the stop button, a cable's cores and their copper, a warning plate), a swatch each, dirtied. */
export function bitsTexture(r: Random): THREE.CanvasTexture {
  return canvasTexture(256, 160, (ctx) => {
    BITS.forEach((b, i) => {
      ctx.fillStyle = BIT_COLOURS[b];
      ctx.fillRect(i * 32, 0, 32, 32);
      for (let k = 0; k < 24; k++) {
        ctx.fillStyle = `rgba(60,46,32,${0.06 + r() * 0.16})`;
        ctx.fillRect(i * 32 + r() * 28, r() * 28, 1 + r() * 4, 1 + r() * 4);
      }
    });
    // Under them the junction box's warning plate: a lightning flash in its triangle over the one word, on a yellow that has faded.
    ctx.fillStyle = '#aa9a5c';
    ctx.fillRect(0, 32, 256, 128);
    const shape = (colour: string, points: readonly P3[]): void => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
    };
    const ink = '#2b2922';
    shape(ink, [[128, 38], [180, 116], [76, 116]]);
    shape('#aa9a5c', [[128, 50], [168, 110], [88, 110]]);
    shape(ink, [[134, 62], [116, 88], [127, 88], [121, 107], [141, 80], [130, 80]]);
    ctx.fillStyle = ink;
    ctx.font = 'bold 36px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DANGER', 128, 138);
    for (let k = 0; k < 90; k++) {
      ctx.fillStyle = r() < 0.5 ? `rgba(206,196,164,${0.1 + r() * 0.3})` : `rgba(104,62,34,${0.1 + r() * 0.35})`;
      ctx.fillRect(r() * 250, 32 + r() * 122, 1 + r() * 5, 1 + r() * 5);
    }
  });
}

/** Years of stone dust lain on a part of a page that faces up: pale drifts, thickest in the middle where the rain doesn't wash it off an edge. */
function dusted(r: Random, tex: THREE.CanvasTexture, [x0, y0, w, h]: Rect): THREE.CanvasTexture {
  const ctx = context2d(tex.image, 'the dust on the plant');
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  for (let i = 0; i < 70; i++) {
    const [x, y, s] = [x0 + (0.08 + r() * 0.84) * w, y0 + (0.1 + r() * 0.8) * h, 14 + r() * 70];
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, `rgba(176,166,142,${0.14 + r() * 0.2})`);
    g.addColorStop(1, 'rgba(176,166,142,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
  ctx.restore();
  return tex;
}

/** The three pages painted: the frames', the machines' (dust on the screen's lid) and the generator's canopy. */
export function plantPages(r: Random): { frame: THREE.CanvasTexture; machine: THREE.CanvasTexture; canopy: THREE.CanvasTexture } {
  return {
    frame: paintPage(r, FRAME, '#64686a', 0.7),
    machine: dusted(r, paintPage(r, MACHINE, '#455b64', 1.1), MACHINE.parts.lid),
    canopy: dusted(r, paintPage(r, CANOPY, '#50644f', 0.55), CANOPY.parts.roof),
  };
}

/** A steel box on a page: the rect `side` on its z faces, `ends` on the others, each seen square on; placed as `Parts.add` places a piece. */
export function steel(
  p: Parts, m: THREE.Material, page: Page, side: string, [w, h, d]: P3, [x, y, z]: P3, [rx, ry, rz]: P3 = [0, 0, 0], { ends = side, other = side }: { ends?: string; other?: string } = {},
): void {
  const geo = sheet(new THREE.BoxGeometry(w, h, d).translate(x, y, z), page, page.parts[side], { ends: page.parts[ends], other: page.parts[other] }); // laid where it stands, so no two bars start at the same place along the trim
  p.add(m, geo.translate(-x, -y, -z), x, y, z, rx, ry, rz);
}

/** A round bar from `a` to `b` on a page's trim, its wear by its length. */
export function pole(p: Parts, m: THREE.Material, page: Page, a: P3, b: P3, r: number, { r2 = r, sides = 8, open = true }: { r2?: number; sides?: number; open?: boolean } = {}): void {
  const way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = way.length();
  const geo = new THREE.CylinderGeometry(r2, r, len, sides, 1, open);
  const uv = geo.getAttribute('uv');
  const [tx, ty, tw, th] = page.trim;
  const share = Math.min(1, len / page.trimM);
  const from = Math.abs(Math.sin(a[0] * 7.9 + a[1] * 9.1 + a[2] * 4.3 + b[2] * 3.1) * 43.7) % 1;
  for (let i = 0; i < uv.count; i++) {
    const u = (from * (1 - share) + uv.getY(i) * share) * (tw - 4) + tx + 2;
    uv.setXY(i, u / page.w, 1 - (ty + th * (0.15 + 0.7 * Math.abs(uv.getX(i) * 2 - 1))) / page.h); // out and back round it, so there is no seam
  }
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
  p.add(m, geo, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

/** Flat plates from `corners` (four of each, going round), each turned to face `out`, in one geometry with texture coordinates `tile` metres a tile. */
export function plates(quads: ReadonlyArray<{ at: readonly P3[]; out: P3 }>, tile = 1.2): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const [a, b, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const { at, out } of quads) {
    a.set(at[1][0] - at[0][0], at[1][1] - at[0][1], at[1][2] - at[0][2]);
    b.set(at[2][0] - at[0][0], at[2][1] - at[0][1], at[2][2] - at[0][2]);
    n.crossVectors(a, b);
    const ring = n.x * out[0] + n.y * out[1] + n.z * out[2] < 0 ? [at[0], at[3], at[2], at[1]] : at;
    const axis = Math.abs(n.x) > Math.abs(n.y) && Math.abs(n.x) > Math.abs(n.z) ? 0 : Math.abs(n.y) > Math.abs(n.z) ? 1 : 2;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const q = ring[i];
      pos.push(q[0], q[1], q[2]);
      uv.push((axis === 0 ? q[2] : q[0]) / tile, (axis === 1 ? q[2] : q[1]) / tile);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** A plate `t` thick whose outer face is `at` (four corners, going round), its back `t` behind it away from `out`. */
export function slab(at: readonly P3[], out: P3, t: number, tile = 1.2): THREE.BufferGeometry {
  const n = new THREE.Vector3(out[0], out[1], out[2]).normalize();
  const back = at.map((q) => [q[0] - n.x * t, q[1] - n.y * t, q[2] - n.z * t]);
  const mid = at.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4, s[2] + q[2] / 4], [0, 0, 0]);
  const sides = at.map((q, i) => {
    const k = (i + 1) % 4;
    return { at: [q, at[k], back[k], back[i]], out: [(q[0] + at[k][0]) / 2 - mid[0], (q[1] + at[k][1]) / 2 - mid[1], (q[2] + at[k][2]) / 2 - mid[2]] };
  });
  return plates([{ at, out }, { at: back, out: [-n.x, -n.y, -n.z] }, ...sides], tile);
}

/** A ring of bands between rectangles, each `[half x, y, half z]`, out of the first, over and back to it: a hopper's shell or its rim, its corners mitred. */
export function bands(loops: readonly P3[], sides: readonly number[] = [0, 1, 2, 3], closed = true): Array<{ at: readonly P3[]; out: P3 }> {
  const corner = ([x, y, z]: P3, i: number): number[] => [i % 4 === 0 || i % 4 === 1 ? x : -x, y, i % 4 === 0 || i % 4 === 3 ? z : -z];
  const out: Array<{ at: readonly P3[]; out: P3 }> = [];
  for (let l = 0; l < (closed ? loops.length : loops.length - 1); l++) {
    const [a, b] = [loops[l], loops[(l + 1) % loops.length]];
    for (const s of sides) {
      const at = [corner(a, s), corner(a, s + 1), corner(b, s + 1), corner(b, s)];
      const [u, v] = [new THREE.Vector3().fromArray(at[1]).sub(new THREE.Vector3().fromArray(at[0])), new THREE.Vector3().fromArray(at[3]).sub(new THREE.Vector3().fromArray(at[0]))];
      out.push({ at, out: u.cross(v).toArray() });
    }
  }
  return out;
}

/** Bolt heads (the fixings kit's) at `points`, all facing `normal`. */
export function bolts(p: Parts, m: THREE.Material, points: readonly P3[], normal: P3, size = 0.024, kind = 'hex'): void {
  const geo = boltsMesh(points, normal, m, { size, kind, washer: false }).geometry;
  const uv = new Float32Array(geo.getAttribute('position').count * 2);
  for (let i = 0; i < uv.length; i++) uv[i] = (i * 0.37) % 0.3; // a patch of the rust, so each head is a little uneven
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  p.add(m, geo);
}

/** The junction box's warning plate, `w` by `h`, facing -x. */
export function warningPlate(w: number, h: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.8);
  return geo.rotateY(-Math.PI / 2);
}

/** Galvanised steel gone dull, one tile half a metre square: an even grey, mottled, freckled and a little dirty, with nothing drawn out along it. */
export function dulledGalvanising(r: Random): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#868b8b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const [x, y, s] = [r() * w, r() * h, 8 + r() * 26];
      const colour = r() < 0.5 ? '112,118,120' : '164,168,164';
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s);
        g.addColorStop(0, `rgba(${colour},0.3)`);
        g.addColorStop(1, `rgba(${colour},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - s, y + dy - s, s * 2, s * 2);
      }
    }
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = r() < 0.55 ? `rgba(70,68,62,${0.08 + r() * 0.2})` : `rgba(206,208,200,${0.08 + r() * 0.2})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6);
    }
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(112,70,42,${0.2 + r() * 0.3})`;
      ctx.beginPath();
      ctx.arc(r() * w, r() * h, 0.8 + r() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Gives every corner of `geo` the one colour, a swatch of `bitsTexture`. */
export function swatch(geo: THREE.BufferGeometry, bit: Bit): THREE.BufferGeometry {
  const p = geo.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (BITS.indexOf(bit) + 0.3 + 0.4 * ((i * 0.37) % 1)) / BITS.length;
    uv[i * 2 + 1] = 0.8 + (0.3 + 0.4 * ((i * 0.61) % 1)) / 5; // the top fifth of it
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
