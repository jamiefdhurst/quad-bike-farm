import * as THREE from 'three';
import { cabMats, merge, mesh, type KitMats } from './parts.ts';
import { boltCircle } from '../../world/kits/fixings.ts';
import { lathe } from '../quadGeometry.ts';
import { type Kit } from '../../world/kits/catalogue.ts';

// Road wheels (TODO 340): a pressed steel wheel (plain, or with slots or round holes round its face), a domed hubcap, a full plastic
// trim, and alloys in a few patterns. Axle along X, centred on the hub; `side` +1 is outboard to +X. They go in the wheel's `spin`
// group under the kit's tyre (tread.js). The spoke pattern of an alloy and the holes of a steel wheel are pure (tested).

export const ROAD_WHEEL_KINDS = ['steel', 'slots', 'holes', 'hubcap', 'trim', 'alloy'];

/** Where the holes or slots in a steel wheel's face go: `n` centres round a circle of radius `r` (in the YZ plane), offset half a pitch from the nuts. */
export function faceOpenings(n: number, r: number): number[][] {
  return boltCircle(n, r, Math.PI / n).map(([a, b]) => [0, a, b]);
}

/** An alloy's spokes: `n` of them, each { angle, width (radians at the rim), split (a twin spoke) } for `style` 'star', 'twin' or 'turbine'. */
export function alloySpokes(style: string, n = 5): { angle: number; width: number; split: boolean; twist?: number }[] {
  const angles = Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2);
  if (style === 'star') return angles.map((angle) => ({ angle, width: 0.32, split: false }));
  if (style === 'twin') return angles.map((angle) => ({ angle, width: 0.4, split: true }));
  if (style === 'turbine') return Array.from({ length: n * 3 }, (_, i) => ({ angle: (i / (n * 3)) * Math.PI * 2, width: 0.12, split: false, twist: 0.4 }));
  throw new Error(`Unknown alloy style: ${style}`);
}

/**
 * A road wheel of `kind` with a rim of radius `rimR` (the tyre's bead) and `width`. Options: `side`, `nuts` (4 or 5), `style` for an
 * alloy ('star', 'twin', 'turbine'), `spokes`; a trim's `style` 'ovals' is a smooth one with a ring of oval holes, 'slots' a flat disc with five long curved slots round its edge. Returns a group; mats: `rim` (the steel or alloy), `cap`, `trim`.
 */
export function buildRoadWheel(
  kind = 'steel',
  { rimR = 0.165, width = 0.14, side = 1, nuts = 4, style = 'star', spokes = 5, mats = {} }: { rimR?: number; width?: number; side?: number; nuts?: number; style?: string; spokes?: number; mats?: KitMats } = {},
): THREE.Group {
  if (!ROAD_WHEEL_KINDS.includes(kind)) throw new Error(`Unknown road wheel: ${kind}`);
  const m = { ...cabMats(), ...mats };
  const g = new THREE.Group();
  g.name = `roadWheel_${kind}`;
  const rimMat = mats.rim ?? (kind === 'alloy' ? m.alloy : m.paintedSteel);
  const face = side * (width / 2 - 0.02); // the face sits in a little from the outer flange
  // The barrel and its two flanges (one under a slotted trim, whose own rim covers the other).
  const barrel: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(rimR - 0.005, rimR - 0.005, width, 32, 1, true).rotateZ(Math.PI / 2)];
  const within = new THREE.CylinderGeometry(rimR - 0.0055, rimR - 0.0055, width, 32, 1, true).rotateZ(Math.PI / 2); // its inside, or you see the ground through the wheel past the edge of its face
  within.index?.array.reverse();
  const facing = within.attributes.normal;
  for (let i = 0; i < facing.count; i++) facing.setXYZ(i, -facing.getX(i), -facing.getY(i), -facing.getZ(i));
  barrel.push(within);
  for (const s of style === 'slots' && kind === 'trim' ? [-side] : [-1, 1]) barrel.push(new THREE.TorusGeometry(rimR, 0.007, 6, 32).rotateY(Math.PI / 2).translate((s * width) / 2, 0, 0));
  mesh(merge(barrel), rimMat, g, 'wheelBarrel');
  const dark: THREE.BufferGeometry[] = [];
  if (kind === 'alloy') {
    const ring = lathe([[rimR * 0.98, 0], [rimR * 0.85, side * 0.01], [rimR * 0.3, side * 0.03], [rimR * 0.18, side * 0.035]], 32).rotateZ(-Math.PI / 2).translate(face, 0, 0);
    const parts: THREE.BufferGeometry[] = [ring, new THREE.CylinderGeometry(rimR * 0.22, rimR * 0.22, 0.04, 20).rotateZ(Math.PI / 2).translate(face + side * 0.015, 0, 0)];
    for (const sp of alloySpokes(style, spokes)) {
      for (const k of sp.split ? [-0.09, 0.09] : [0]) {
        const a = sp.angle + k;
        const len = rimR * 0.78;
        const geo = new THREE.BoxGeometry(0.018, len, sp.split ? 0.016 : rimR * sp.width * 0.5);
        geo.deleteAttribute('uv');
        geo.translate(0, rimR * 0.2 + len / 2, 0);
        if (sp.twist) geo.rotateY(sp.twist);
        geo.rotateX(a);
        geo.translate(face + side * 0.012, 0, 0);
        parts.push(geo);
      }
    }
    mesh(merge(parts), rimMat, g, 'wheelFace');
    dark.push(new THREE.CylinderGeometry(rimR * 0.97, rimR * 0.97, 0.004, 32).rotateZ(Math.PI / 2).translate(face - side * 0.01, 0, 0));
  } else {
    // A pressed steel disc, dished out to the hub, with its openings dark behind.
    mesh(lathe([[rimR * 0.98, 0], [rimR * 0.7, side * 0.006], [rimR * 0.5, side * 0.022], [rimR * 0.32, side * 0.024], [rimR * 0.3, side * 0.03], [0.001, side * 0.03]], 32).rotateZ(-Math.PI / 2).translate(face, 0, 0), rimMat, g, 'wheelFace');
    if (kind === 'slots' || kind === 'holes') {
      for (const p of faceOpenings(kind === 'slots' ? 8 : 6, rimR * 0.62)) {
        const hole = kind === 'slots' ? new THREE.BoxGeometry(0.004, 0.018, 0.04) : new THREE.CylinderGeometry(rimR * 0.1, rimR * 0.1, 0.004, 14).rotateZ(Math.PI / 2);
        hole.deleteAttribute('uv');
        if (kind === 'slots') hole.rotateX(Math.atan2(p[2], p[1]));
        hole.translate(face + side * 0.008, p[1], p[2]);
        dark.push(hole);
      }
    }
  }
  if (dark.length) mesh(merge(dark), m.dark, g, 'wheelDark');
  // The nuts, then whatever covers the middle.
  const nutGeo = boltCircle(nuts, rimR * 0.28).map(([y, z]) => new THREE.CylinderGeometry(0.009, 0.009, 0.014, 6).rotateZ(Math.PI / 2).translate(face + side * 0.035, y, z));
  if (kind !== 'trim' && kind !== 'hubcap') mesh(merge(nutGeo), m.steel, g, 'wheelNuts');
  if (kind === 'hubcap' || kind === 'trim') {
    const capR = kind === 'trim' ? rimR * 1.02 : rimR * 0.45;
    const prof = kind === 'trim' ? [[capR, 0], [capR * 0.92, side * 0.012], [capR * 0.55, side * 0.022], [capR * 0.3, side * 0.03], [0.001, side * 0.034]] : [[capR, 0], [capR * 0.85, side * 0.02], [capR * 0.4, side * 0.035], [0.001, side * 0.038]];
    if (kind === 'trim' && style === 'slots') { // an '80s family car's: a flat disc inside a raised rim, joined by five short spokes with a raised bar along each
      const R = rimR * 1.07;
      const at = face + side * 0.03;
      const cap: THREE.BufferGeometry[] = [lathe([[R, -0.006], [R * 0.99, 0.006], [R * 0.955, 0.0115], [R * 0.915, 0.0105], [R * 0.9, 0.007], [R * 0.79, 0.007], [R * 0.775, 0.0125], [R * 0.74, 0.015], [R * 0.4, 0.0175], [0.001, 0.0185]].map(([r, x]) => [r, side * x]), 32).rotateZ(-Math.PI / 2)];
      const holes: THREE.BufferGeometry[] = [];
      const turned = (geo: THREE.BufferGeometry, a: number) => geo.rotateZ(a).rotateY((side * Math.PI) / 2); // drawn facing +z, its middle at the top
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        holes.push(turned(new THREE.RingGeometry(R * 0.765, R * 0.908, 8, 1, Math.PI / 2 + 0.13, (Math.PI * 2) / 5 - 0.26).translate(0, 0, 0.0085), a));
        cap.push(turned(new THREE.BoxGeometry(R * 0.2, R * 0.16, 0.009).translate(0, R * 0.845, 0.0072), a));
        cap.push(turned(new THREE.BoxGeometry(0.009, R * 0.3, 0.003).translate(0, R * 0.7, 0.0163), a)); // the raised bar along each
      }
      for (const o of [...cap, ...holes]) o.deleteAttribute('uv').translate(at, 0, 0);
      mesh(merge(cap), mats.cap ?? m.greyPlastic, g, 'wheelCap');
      mesh(merge(holes), m.dark, g, 'trimVents');
      return g;
    }
    if (kind === 'trim' && style === 'ovals') { // a '90s small car's: smooth and nearly flat, a ring of oval holes round it and the nuts' own caps in the middle
      const R = rimR * 1.08;
      const dome = [[R, -0.006], [R * 0.985, 0.003], [R * 0.93, 0.009], [R * 0.8, 0.0135], [R * 0.55, 0.018], [R * 0.3, 0.021], [0.001, 0.022]];
      const at = face + side * 0.03;
      const onto = (geo: THREE.BufferGeometry, y: number, z: number, out: number) => { // a flat piece facing +z, its long way out from the hub, laid on the dome
        geo.rotateX(-0.055).rotateZ(-Math.atan2(z, y) * side).rotateY((side * Math.PI) / 2);
        return geo.translate(at + side * out, y, z);
      };
      const cap: THREE.BufferGeometry[] = [lathe(dome.map(([r, x]) => [r, side * x]), 36).rotateZ(-Math.PI / 2).translate(at, 0, 0)];
      const holes: THREE.BufferGeometry[] = [];
      for (const [, y, z] of faceOpenings(12, R * 0.775)) {
        const lip = new THREE.RingGeometry(0.0155, 0.0195, 16);
        const p = lip.attributes.position;
        for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.72, p.getY(i) * 1.25, i < 17 ? 0.0012 : -0.0012);
        lip.computeVertexNormals();
        cap.push(onto(lip, y, z, 0.0142));
        const hole = new THREE.CircleGeometry(0.0157, 16).scale(0.72, 1.25, 1);
        hole.deleteAttribute('uv');
        holes.push(onto(hole, y, z, 0.0152));
      }
      for (const [y, z] of boltCircle(nuts, R * 0.27)) {
        cap.push(new THREE.CylinderGeometry(0.009, 0.0115, 0.007, 14).rotateZ(-side * Math.PI / 2).translate(at + side * 0.0235, y, z));
        holes.push(new THREE.CylinderGeometry(0.0145, 0.0145, 0.001, 14).rotateZ(Math.PI / 2).translate(at + side * 0.0212, y, z)); // each in a dark ring of its own
      }
      for (const o of [...cap, ...holes]) o.deleteAttribute('uv');
      mesh(merge(cap), mats.cap ?? m.greyPlastic, g, 'wheelCap');
      mesh(merge(holes), m.dark, g, 'trimVents');
      return g;
    }
    mesh(lathe(prof, 28).rotateZ(-Math.PI / 2).translate(face + side * 0.03, 0, 0), mats.cap ?? (kind === 'trim' ? m.greyPlastic : m.chrome), g, 'wheelCap');
    if (kind === 'trim') {
      const vents = faceOpenings(10, capR * 0.75).map((p) => {
        const v = new THREE.BoxGeometry(0.003, 0.012, 0.035);
        v.deleteAttribute('uv');
        v.rotateX(Math.atan2(p[2], p[1]));
        return v.translate(face + side * 0.042, p[1], p[2]);
      });
      mesh(merge(vents), m.dark, g, 'trimVents');
    }
  }
  return g;
}

/** What the road wheels kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Road wheels',
  about: 'Road wheels for the vehicles: pressed steel, slotted, holed, hubcapped, trimmed and alloy, each with its nuts',
  helpers: {
    faceOpenings: 'a wheel face\'s openings, as numbers',
    alloySpokes: 'an alloy\'s spokes, as numbers',
  },
  pieces: [
    {
      name: 'buildRoadWheel', about: 'A road wheel with its axle along x, its face on the +x side (`side` flips it), without the tyre',
      takes: 'kind, { rimR, width, side, nuts, style, spokes, mats }', kinds: ROAD_WHEEL_KINDS,
      sample: (kind = 'steel') => buildRoadWheel(kind),
    },
  ],
};
