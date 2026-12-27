import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { cabMats, mesh } from './parts.ts';
import { type Kit } from '../../world/kits/catalogue.ts';

// Moulded shapes for a car's inside (#2313): a skin stretched over rings of points, which a dash, the hood over its dials and a padded trim panel all
// are. The numbers are the car's own; nothing here knows which car it is. Every piece keeps its UVs, in metres, so a trim (trim.ts) lies on it at one
// size whatever its shape: `trimScale` turns the metres into that trim's own repeats.

export type Vec3 = readonly [number, number, number];

/** A geometry with an index whatever it came with, so that it merges with the others. */
export function indexed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return g;
}

/**
 * A box with its edges cut back flat by `c`: they catch the light as a folded or cast part's do, for 44 triangles where a rounded box takes 300. For the
 * small hard parts outside (hinges, brackets, a bumper's irons). No UVs.
 */
export function bevelBox(w: number, h: number, d: number, c: number): THREE.BufferGeometry {
  const half = [w / 2, h / 2, d / 2];
  const cut = Math.min(c, ...half.map((v) => v * 0.9));
  const points = [0, 1, 2].flatMap((face) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => { // each corner three times, once on each of the faces it joins
    const at = half.map((v, i) => (k & (1 << i) ? 1 : -1) * (i === face ? v : v - cut));
    return new THREE.Vector3(at[0], at[1], at[2]);
  }));
  return new ConvexGeometry(points);
}

/** Several geometries as one, UVs and all (parts.ts's `merge` drops them). A piece without UVs is given blank ones. */
export function mergeTrim(geos: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(geos.map((g) => {
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 2).fill(0), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    return indexed(g);
  }));
}

/**
 * The skin over `rings`, each with as many points as the next: from ring to ring, and round each one if it is `closed`. An edge that turns by more than
 * `crease` (radians) stays sharp, anything softer is lit as a curve. Faces look out where the rings run anticlockwise seen from the far end.
 */
export function skinRings(rings: readonly (readonly Vec3[])[], { closed = false, crease = 0.7, flip = false }: { closed?: boolean; crease?: number; flip?: boolean } = {}): THREE.BufferGeometry {
  const n = rings[0].length;
  const across = closed ? n + 1 : n;
  const pos: number[] = [];
  const uv: number[] = [];
  const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let along = 0;
  rings.forEach((ring, i) => {
    if (i) along += Math.max(...[0, n >> 2, n >> 1].map((k) => far(ring[k], rings[i - 1][k])));
    let round = 0;
    for (let k = 0; k < across; k++) {
      const p = ring[k % n];
      if (k) round += far(p, ring[k - 1]);
      pos.push(...p);
      uv.push(along, round);
    }
  });
  const idx: number[] = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let k = 0; k + 1 < across; k++) {
      const [a, b, c, d] = [i * across + k, i * across + k + 1, (i + 1) * across + k + 1, (i + 1) * across + k];
      if (flip) idx.push(a, d, c, a, c, b);
      else idx.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return indexed(toCreasedNormals(g, crease));
}

/** A flat face over a ring of points (the end of a moulding), looking the way `facing` does. */
export function capRing(ring: readonly Vec3[], facing: Vec3): THREE.BufferGeometry {
  const main = [0, 1, 2].reduce((m, i) => (Math.abs(facing[i]) > Math.abs(facing[m]) ? i : m), 0);
  const [u, v] = [0, 1, 2].filter((i) => i !== main);
  const flat = ring.map((p) => new THREE.Vector2(p[u], p[v]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ring.flat(), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(ring.flatMap(() => [...facing]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(flat.flatMap((p) => [p.x, p.y]), 2));
  const idx: number[] = [];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, [])) {
    const [A, B, C] = [a, b, c].map((i) => new THREE.Vector3(...ring[i]));
    const out = B.sub(A).cross(C.sub(A)).dot(new THREE.Vector3(...facing)) > 0;
    idx.push(...(out ? [a, b, c] : [a, c, b]));
  }
  g.setIndex(idx);
  return g;
}

/** A rounded oblong's outline, `w` by `h` round the origin with corners of radius `r`, anticlockwise from the right: [across, up] points, `steps` to a corner. */
export function roundedLoop(w: number, h: number, r: number, steps = 4): [number, number][] {
  const out: [number, number][] = [];
  for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let i = 0; i <= steps; i++) {
      const a = ((from + i / steps) * Math.PI) / 2;
      out.push([sx * (w / 2 - r) + r * Math.cos(a), sy * (h / 2 - r) + r * Math.sin(a)]);
    }
  }
  return out;
}

/** A padded slab `w` by `h` with corners of radius `r`, `thick` through with its edges rounded over, flat faces to +z and -z, round the origin (a sun visor, a mirror's shell). `fine` false has a third of the triangles, for a switch or a slot. */
export function paddedSlab(w: number, h: number, r: number, thick: number, fine = true): THREE.BufferGeometry {
  const ease = Math.min(thick * 0.45, r * 0.8);
  const shape = new THREE.Shape(roundedLoop(w - ease * 2, h - ease * 2, r - ease * 0.5, fine ? 5 : 2).map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: thick - ease * 2, bevelEnabled: true, bevelSize: ease, bevelThickness: ease, bevelSegments: fine ? 2 : 1, curveSegments: 1 }).translate(0, 0, ease - thick / 2);
}

/**
 * A closed block across the car with its long edges eased: `section` is its outline ([forward, up] points going the way a dash's do), from `x0` to `x1`.
 * The solid parts of a dash (its ends, its middle) are these, let in to the open moulding, so their side walls are flat.
 */
export function buildDashBlock({ x0, x1, section, ease = 0.006 }: { x0: number; x1: number; section: readonly (readonly [number, number])[]; ease?: number }, mat: THREE.Material = cabMats().plastic): THREE.Mesh {
  const [cz, cy] = [0, 1].map((k) => section.reduce((s, p) => s + p[k], 0) / section.length);
  const eased = section.map(([z, y]): [number, number] => {
    const l = Math.hypot(z - cz, y - cy) || 1;
    return [z - ((z - cz) / l) * ease, y - ((y - cy) / l) * ease];
  });
  const [a, b] = [Math.max(x0, x1), Math.min(x0, x1)];
  return buildDashMoulding([{ x: a, section: eased }, { x: a - ease * 0.3, section: section.map((p, i): [number, number] => [(p[0] + eased[i][0]) / 2 + (p[0] - eased[i][0]) * 0.2, (p[1] + eased[i][1]) / 2 + (p[1] - eased[i][1]) * 0.2]) }, { x: a - ease, section },
    { x: b + ease, section }, { x: b + ease * 0.3, section: section.map((p, i): [number, number] => [(p[0] + eased[i][0]) / 2 + (p[0] - eased[i][0]) * 0.2, (p[1] + eased[i][1]) / 2 + (p[1] - eased[i][1]) * 0.2]) }, { x: b, section: eased }], mat);
}

/** One ring of a hood: how far forward its top and its foot are, their heights, its width and its corners. */
export interface HoodRing { top: readonly [number, number]; foot: readonly [number, number]; w: number; r: number }

/** The hood round a cluster of dials: rings, each a [forward, up] top and foot, from where it leaves the dash, over its rolled lip and back in to the dials. */
export function buildDashHood(rings: readonly HoodRing[], mat: THREE.Material = cabMats().plastic): THREE.Mesh {
  return mesh(skinRings(rings.map(({ top, foot, w, r }) => {
    const h = top[1] - foot[1];
    return roundedLoop(w, h, r).map(([x, y]): Vec3 => {
      const t = y / h + 0.5;
      return [x, foot[1] + h * t, foot[0] + (top[0] - foot[0]) * t];
    });
  }), { closed: true, crease: 0.9, flip: true }), mat);
}

/**
 * A dash across the car as one moulding: `stations` from the car's left (+x) to its right, each its section there, [forward, up] points going from the
 * foot of the screen over the top and down the face to underneath. Its two ends are closed.
 */
export function buildDashMoulding(stations: readonly { x: number; section: readonly (readonly [number, number])[] }[], mat: THREE.Material = cabMats().plastic): THREE.Mesh {
  const rings = stations.map(({ x, section }) => section.map(([z, y]): Vec3 => [x, y, z]));
  return mesh(mergeTrim([skinRings(rings, { crease: 0.62 }), capRing(rings[0], [1, 0, 0]), capRing(rings[rings.length - 1], [-1, 0, 0])]), mat);
}

const SAMPLE: readonly (readonly [number, number])[] = [[0.3, 0.2], [0.2, 0.22], [0.16, 0.2], [0.15, 0.13], [0.02, 0.12], [0, 0.1], [0.01, 0], [0.25, -0.02]];

/** What the moulded shapes hold (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Mouldings',
  about: 'A car\'s dash and the hood over its dials, each one moulding from its own numbers, with UVs in metres',
  helpers: {
    bevelBox: 'a small hard part\'s box with its edges cut back flat, as a geometry',
    indexed: 'gives a geometry handed in an index',
    mergeTrim: 'merges geometries handed in, keeping their UVs',
    skinRings: 'a skin over rings of points handed in, which the pieces here are made with',
    capRing: 'closes the end of a skin handed in',
    roundedLoop: 'a rounded oblong\'s outline, as points',
    paddedSlab: 'a slab with rounded corners and edges, as a geometry (a sun visor, a mirror\'s shell)',
  },
  pieces: [
    {
      name: 'buildDashMoulding', about: 'A dash across the car, its section given at each place along it', takes: 'stations, material',
      sample: () => buildDashMoulding([{ x: 0.5, section: SAMPLE }, { x: -0.5, section: SAMPLE }]),
    },
    {
      name: 'buildDashBlock', about: 'A solid part of a dash (an end, the middle), its long edges eased', takes: '{ x0, x1, section, ease }, material',
      sample: () => buildDashBlock({ x0: -0.1, x1: 0.1, section: SAMPLE }),
    },
    {
      name: 'buildDashHood', about: 'The hood round a cluster of dials, with its rolled lip', takes: 'rings, material',
      sample: () => buildDashHood([{ top: [0.2, 0.18], foot: [0.1, 0], w: 0.42, r: 0.04 }, { top: [0, 0.18], foot: [0.05, 0], w: 0.4, r: 0.04 }, { top: [0.01, 0.16], foot: [0.06, 0.02], w: 0.37, r: 0.03 }]),
    },
  ],
};
