import * as THREE from 'three';
import { cabMats, merge, mesh, rounded } from './parts.ts';
import { trimMaterial, trimScale } from './trim.ts';
import { sweepGeometry } from '../quadGeometry.ts';
import { type Kit } from '../../world/kits/catalogue.ts';

// Trim panels for a car's doors and the sides beside its back seat (#2313), from the car's own numbers: a vinyl card with its pleats and ribs pressed
// in, an armrest, a map pocket, a winder and a catch. A card is built for the car's left side: it lies in a plane of constant x with its face towards
// -x, z along the car and y up, in whatever frame its numbers are in; `side` -1 gives the right-hand one.

/** `from` and `to` along the car, `foot` and `top` up it; `corner` rounds the two lower corners. Pleats are upright, ribs level; both stand `proud`. */
export interface CardShape {
  x: number; from: number; to: number; foot: number; top: number; corner: number;
  pleats?: readonly number[]; ribs?: readonly number[];
  armrest?: { from: number; to: number; y: number; h: number; out: number };
  pocket?: { from: number; to: number; foot: number; top: number; out: number };
  winder?: { z: number; y: number; arm: readonly [number, number] };
  handle?: { z: number; y: number; reach: number };
}

export interface CardMats { card: THREE.Material; black: THREE.Material; bright: THREE.Material }

const PROUD = 0.0035; // how far a pleat stands out of the card
const WELT = 0.006; // and half how wide it is

/** The lines a panel's points are on, across a pressed welt at each of `at`. */
const lines = (from: number, to: number, at: readonly number[], fine: boolean): { v: number; up: boolean }[] => [
  { v: from, up: false }, ...at.flatMap((v) => (fine ? [{ v: v - WELT, up: false }, { v, up: true }, { v: v + WELT, up: false }] : [])), { v: to, up: false },
];

/** The card itself: its face with the pleats down to the first rib, and its edge turned back to the door. */
export function cardGeometry(n: CardShape, fine = true): THREE.BufferGeometry {
  const ribs = n.ribs ?? [];
  const ys = [...new Set([n.foot, n.foot + n.corner * 0.3, n.foot + n.corner, ...lines(n.foot, n.top, ribs, fine).map((l) => l.v)])].sort((a, b) => a - b);
  const zs = lines(n.from, n.to, n.pleats ?? [], fine);
  const topRib = ribs.length ? Math.max(...ribs) : n.foot;
  const inset = (y: number) => {
    const t = Math.max(0, 1 - (y - n.foot) / n.corner);
    return n.corner * (1 - Math.sqrt(1 - t * t));
  };
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const w = zs.length + 2;
  for (const y of ys) {
    const rib = ribs.some((r) => Math.abs(r - y) < 1e-6);
    const row = zs.map(({ v, up }, i) => ({ z: i === 0 ? n.from + inset(y) : i === zs.length - 1 ? n.to - inset(y) : v, out: rib || (up && y > topRib) ? PROUD : 0 }));
    for (const { z, out } of [{ z: row[0].z, out: -0.015 }, ...row, { z: row[row.length - 1].z, out: -0.015 }]) {
      pos.push(n.x - out, y, z);
      uv.push(z, y);
    }
  }
  for (let r = 0; r + 1 < ys.length; r++) for (let k = 0; k + 1 < w; k++) idx.push(r * w + k, r * w + k + 1, (r + 1) * w + k, (r + 1) * w + k, r * w + k + 1, (r + 1) * w + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return trimScale(g, 'vinyl');
}

/** A card with its furniture. `fine` false is the bare card, for a car going by. */
export function buildDoorCard(n: CardShape, { mats, side = 1, fine = true }: { mats: CardMats; side?: 1 | -1; fine?: boolean }): THREE.Group {
  const g = new THREE.Group();
  const vinyl = [cardGeometry(n, fine)];
  const black: THREE.BufferGeometry[] = [];
  const bright: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.004, 0.009, n.to - n.from).translate(n.x - 0.001, n.top + 0.003, (n.from + n.to) / 2)]; // the bright strip along its top
  const { armrest: a, pocket: p, winder: w, handle: h } = n;
  if (fine && a) {
    // A padded bar on two feet, its ends turned in to the card.
    const [z0, z1] = [a.from, a.to];
    const r = a.h / 2;
    const bar = sweepGeometry([[n.x + 0.004, a.y - 0.012, z0 + 0.004], [n.x - a.out * 0.7, a.y - 0.004, z0 + 0.006], [n.x - a.out, a.y, z0 + 0.03], [n.x - a.out, a.y, z1 - 0.03], [n.x - a.out * 0.7, a.y - 0.004, z1 - 0.006], [n.x + 0.004, a.y - 0.012, z1 - 0.004]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), r, { radial: 10 });
    vinyl.push(bar, rounded(a.out, a.h * 0.7, z1 - z0 - 0.03, 0.008).translate(n.x - a.out / 2, a.y + a.h * 0.08, (z0 + z1) / 2));
  }
  if (fine && p) {
    const front = rounded(p.out, p.top - p.foot, p.to - p.from, 0.012);
    const at = front.attributes.position;
    for (let i = 0; i < at.count; i++) if (at.getY(i) < 0 && at.getX(i) < 0) at.setX(i, at.getX(i) * 0.35); // it leans out towards its mouth
    front.computeVertexNormals();
    vinyl.push(front.translate(n.x - p.out / 2 + 0.004, (p.foot + p.top) / 2, (p.from + p.to) / 2));
    black.push(new THREE.BoxGeometry(p.out - 0.02, 0.003, p.to - p.from - 0.024).translate(n.x - p.out / 2 + 0.006, p.top - 0.0005, (p.from + p.to) / 2)); // its dark mouth
  }
  if (fine && w) {
    const [dz, dy] = w.arm;
    const l = Math.hypot(dz, dy);
    black.push(new THREE.CylinderGeometry(0.019, 0.022, 0.018, 16).rotateZ(Math.PI / 2).translate(n.x - 0.009, w.y, w.z));
    black.push(rounded(0.009, 0.017, l, 0.004).translate(0, 0, l / 2).rotateX(-Math.atan2(dy, dz)).translate(n.x - 0.021, w.y, w.z));
    black.push(new THREE.CylinderGeometry(0.0125, 0.0105, 0.032, 14).rotateZ(Math.PI / 2).translate(n.x - 0.04, w.y + dy, w.z + dz), new THREE.SphereGeometry(0.0125, 12, 6).scale(0.4, 1, 1).translate(n.x - 0.056, w.y + dy, w.z + dz));
  }
  if (fine && h) {
    black.push(rounded(0.01, 0.036, 0.062, 0.004).translate(n.x - 0.003, h.y, h.z));
    black.push(sweepGeometry([[n.x - 0.007, h.y + 0.002, h.z + 0.012], [n.x - 0.016, h.y + 0.003, h.z + 0.03], [n.x - 0.02, h.y + 0.002, h.z + h.reach]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), 0.0055, { radial: 7 }));
  }
  for (const v of vinyl) if (!v.attributes.uv) boxUv(v);
  for (const [list, mat] of [[vinyl, mats.card], [bright, mats.bright]] as const) for (const geo of list) mesh(geo, mat, g);
  if (black.length) mesh(merge(black), mats.black, g);
  if (side < 0) {
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      mirrorX(o.geometry);
    });
  }
  return g;
}

/** UVs, in metres, for a piece that has none: laid on from the way each corner faces most. */
export function boxUv(g: THREE.BufferGeometry, kind = 'vinyl'): THREE.BufferGeometry {
  if (!g.attributes.normal) g.computeVertexNormals();
  const { position: p, normal: n } = g.attributes;
  const uv: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    uv.push(...(x >= y && x >= z ? [p.getZ(i), p.getY(i)] : y >= z ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]));
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return trimScale(g, kind);
}

/** The other side's: a geometry turned over left to right, its faces still looking out. */
export function mirrorX(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const k of ['position', 'normal']) {
    const a = g.attributes[k];
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  const ix = g.index;
  if (ix) {
    for (let i = 0; i < ix.count; i += 3) {
      const b = ix.getX(i + 1);
      ix.setX(i + 1, ix.getX(i + 2));
      ix.setX(i + 2, b);
    }
  }
  return g;
}

/** What the door cards hold (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Door cards',
  about: 'Vinyl trim panels for a car\'s doors and sides, with their armrest, pocket, winder and catch, from its own numbers',
  helpers: {
    cardGeometry: 'the bare card\'s geometry', boxUv: 'gives a geometry handed in UVs in metres', mirrorX: 'turns a geometry handed in over to the other side',
  },
  pieces: [
    {
      name: 'buildDoorCard', about: 'A door card with what is on it, for the car\'s left side or its right', takes: 'numbers, { mats, side, fine }',
      sample: (): THREE.Group => {
        const m = cabMats();
        return buildDoorCard({
          x: 0, from: -0.5, to: 0.5, foot: 0, top: 0.48, corner: 0.05, pleats: [-0.3, -0.15, 0, 0.15, 0.3], ribs: [0.15, 0.17],
          armrest: { from: -0.25, to: -0.02, y: 0.3, h: 0.04, out: 0.05 }, pocket: { from: 0, to: 0.45, foot: 0.02, top: 0.13, out: 0.04 }, winder: { z: 0.3, y: 0.33, arm: [0.08, -0.05] }, handle: { z: 0.12, y: 0.42, reach: 0.08 },
        }, { mats: { card: trimMaterial('vinyl', 0x5e2a22), black: m.plastic, bright: m.chrome } });
      },
    },
  ],
};
