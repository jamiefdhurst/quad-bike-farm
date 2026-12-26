import * as THREE from 'three';
import { cabMats, merge, mesh, rounded, type KitMats } from './parts.ts';
import { lathe } from '../quadGeometry.ts';
import type { Kit } from '../../world/kits/catalogue.ts';

// Lamps for the vehicles (TODO 340): round and rectangular headlamps with a reflector behind a fluted lens, indicators, tail
// clusters and a work lamp. Each faces +Z with its lens's front at about z = 0 and the body behind. The lens is a mesh named
// 'lens' (or 'lens_<part>' on a tail cluster), so the vehicle's light code can light it. The reflector's shape and the lens's
// fluting pattern are pure (tested).

export const LAMP_KINDS = ['round', 'rect', 'indicator', 'tail', 'work'];

/** A parabolic reflector's profile: [[r, z], ...] from the bulb hole out to the rim, `depth` deep, for a lathe. */
export function reflectorProfile(r: number, depth: number, n = 8): number[][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = 0.12 + (0.88 * i) / n;
    return [r * t, -depth * (1 - t * t)];
  });
}

/** The lens's fluting: `rows` by `cols` cells, each a little prism, as a list of [x, y] centres in -0.5..0.5. */
export function lensFlutes(rows: number, cols: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) out.push([(j + 0.5) / cols - 0.5, (i + 0.5) / rows - 0.5]);
  return out;
}

const lensTextures = new Map<string, THREE.CanvasTexture>();
/** A lens's fluted face drawn on a canvas, shared by kind: vertical prisms on a headlamp, a grid on a tail lamp. */
function lensTexture(kind: string) {
  const made = lensTextures.get(kind);
  if (made) return made;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) throw new TypeError('lensTexture: no 2D context');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  const [rows, cols] = kind === 'tail' || kind === 'indicator' ? [8, 8] : [3, 12];
  for (const [x, y] of lensFlutes(rows, cols)) {
    const cx = (x + 0.5) * 128;
    const cy = (y + 0.5) * 128;
    const w = 128 / cols;
    const h = 128 / rows;
    const grad = g.createLinearGradient(cx - w / 2, cy, cx + w / 2, cy);
    grad.addColorStop(0, '#d8d8d8');
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1, '#bcbcbc');
    g.fillStyle = grad;
    g.fillRect(cx - w / 2 + 1, cy - h / 2 + 1, w - 2, h - 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  lensTextures.set(kind, tex);
  return tex;
}

/** A lens material of `base` with the fluting of `kind`: kept apart from the palette's so the light code can set its emissive. */
function lensMaterial(base: THREE.Material, kind: string) {
  const mat = base.clone();
  Reflect.set(mat, 'map', lensTexture(kind)); // the palette's lenses are standard materials; an override's kind is its own
  return mat;
}

/** Puts the fluting of `kind` on a lens cut to a body's own shape: its material `mat`, and `lens` laid out flat over the box it fills from ahead. */
export function fluteLens(lens: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, kind = 'rect'): THREE.BufferGeometry {
  mat.map = lensTexture(kind);
  lens.computeBoundingBox();
  const { min, max } = lens.boundingBox ?? new THREE.Box3();
  const at = lens.attributes.position;
  const uv: number[] = [];
  for (let i = 0; i < at.count; i++) uv.push((at.getX(i) - min.x) / (max.x - min.x || 1), (at.getY(i) - min.y) / (max.y - min.y || 1));
  lens.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return lens;
}

/**
 * A lamp of `kind`: 'round' (a 7-inch headlamp in a chrome ring: `r`), 'rect' (a rectangular headlamp: `w`, `h`), 'indicator' (a
 * small amber lamp), 'tail' (a cluster of red, amber and clear: `w`, `h`), 'work' (a square work lamp on a bracket). Returns a group.
 */
export function buildLamp(kind = 'round', { r = 0.09, w = 0.18, h = 0.11, mats = {} }: { r?: number; w?: number; h?: number; mats?: KitMats } = {}): THREE.Group {
  const m = { ...cabMats(), ...mats };
  const g = new THREE.Group();
  g.name = `lamp_${kind}`;
  if (kind === 'round' || kind === 'work') {
    const rr = kind === 'work' ? 0.06 : r;
    const depth = rr * 0.7;
    mesh(lathe(reflectorProfile(rr * 0.96, depth), 24).rotateX(Math.PI / 2).translate(0, 0, -0.004), m.reflector, g, 'reflector');
    mesh(new THREE.CylinderGeometry(rr * 1.02, rr * 0.85, depth + 0.02, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, -depth / 2 - 0.01), mats.body ?? m.paintedSteel, g, 'lampBody');
    mesh(new THREE.TorusGeometry(rr * 1.0, rr * 0.06, 6, 28), mats.rim ?? m.chrome, g, 'lampRim');
    const lens = new THREE.SphereGeometry(rr * 2.2, 24, 4, 0, Math.PI * 2, 0, 0.47).rotateX(Math.PI / 2).translate(0, 0, -rr * 2.2 * Math.cos(0.47) + 0.002);
    mesh(lens, lensMaterial(mats.lens ?? m.lensClear, 'round'), g, 'lens');
    if (kind === 'work') mesh(merge([rounded(0.03, 0.08, 0.02, 0.004).translate(0, -0.08, -0.04), new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8).rotateZ(Math.PI / 2).translate(0, -0.05, -0.04)]), m.steel, g, 'lampBracket');
  } else if (kind === 'rect') {
    mesh(rounded(w, h, 0.06, 0.012).translate(0, 0, -0.035), mats.body ?? m.plastic, g, 'lampBody');
    mesh(rounded(w * 0.92, h * 0.86, 0.02, 0.01).translate(0, 0, -0.02), m.reflector, g, 'reflector');
    mesh(rounded(w * 0.94, h * 0.88, 0.006, 0.008), lensMaterial(mats.lens ?? m.lensClear, 'rect'), g, 'lens');
  } else if (kind === 'indicator') {
    mesh(rounded(0.06, 0.035, 0.03, 0.01).translate(0, 0, -0.015), mats.body ?? m.plastic, g, 'lampBody');
    mesh(rounded(0.056, 0.031, 0.008, 0.009).translate(0, 0, 0.001), lensMaterial(mats.lens ?? m.lensAmber, 'indicator'), g, 'lens');
  } else if (kind === 'tail') {
    mesh(rounded(w, h, 0.05, 0.01).translate(0, 0, -0.026), mats.body ?? m.plastic, g, 'lampBody');
    // Red down the outer half, amber over clear down the inner half.
    for (const [name, mat, x, y, ph] of [['red', m.lensRed, -0.25, 0, h], ['amber', m.lensAmber, 0.25, h / 4, h / 2], ['clear', m.lensClear, 0.25, -h / 4, h / 2]] as const) {
      mesh(rounded(w * 0.47, ph - 0.006, 0.008, 0.005).translate(x * w, y, 0.001), lensMaterial(mats[`lens_${name}`] ?? mat, 'tail'), g, `lens_${name}`);
    }
  } else {
    throw new Error(`Unknown lamp: ${kind}`);
  }
  return g;
}

/** What the lamps kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Lamps',
  about: 'Head, tail, indicator and work lamps for the vehicles, each lens named for the light code',
  helpers: {
    fluteLens: 'the fluting on a lens cut to a car\'s own shape, which a lamp of the kit\'s sizes would not fit',
    reflectorProfile: 'a reflector\'s profile, as numbers',
    lensFlutes: 'a lens\'s fluting, as numbers',
  },
  pieces: [
    {
      name: 'buildLamp', about: 'A lamp facing +z, its lens named `lens` (or `lens_<part>` on a tail cluster) for the light code',
      takes: 'kind, { r, w, h, mats }', kinds: LAMP_KINDS, sample: (kind = 'round') => buildLamp(kind),
    },
  ],
};
