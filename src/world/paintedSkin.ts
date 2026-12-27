// A model laid as triangles that each know their place on one painted sheet (the telephone kiosk, #1545; the street's castings, #1546): so the whole of it is one skin in one material, with
// no joint for a gap to show in, its soft edges smoothed and its hard ones left.

import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export type Vec = readonly [number, number, number];
export type Uv = readonly [number, number];

/** Triangles as they are laid, each corner with its place on the sheet, made one geometry with its soft edges smoothed and its hard ones left. */
export class Skin {
  readonly pos: number[] = [];
  readonly uv: number[] = [];

  tri(a: Vec, b: Vec, c: Vec, ua: Uv, ub: Uv, uc: Uv): void {
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]];
    if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-9) return; // drawn in to a point
    this.pos.push(...a, ...b, ...c);
    this.uv.push(...ua, ...ub, ...uc);
  }

  /** Four corners, anticlockwise as you face it. */
  quad(a: Vec, b: Vec, c: Vec, d: Vec, ua: Uv, ub: Uv, uc: Uv, ud: Uv): void {
    this.tri(a, b, c, ua, ub, uc);
    this.tri(a, c, d, ua, uc, ud);
  }

  geometry(crease = 0.7): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return toCreasedNormals(g, crease);
  }
}

/** Several geometries as one. */
export function merged(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  for (const p of parts) p.dispose();
  return g;
}
