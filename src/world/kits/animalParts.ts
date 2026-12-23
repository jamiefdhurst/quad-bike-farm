// The shapes the farm animals kit builds its animals from (#1397, #1398): shared by the hen (farmAnimals.ts) and the pig (pig.ts), so each
// animal is made the same way. A part is a reshaped sphere, a tube or a lathe along it, shaded by its vertex colours and baked into one geometry.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Kit } from './catalogue.ts';

/**
 * An #rrggbb colour lightened (f > 1) or darkened (f < 1), as #rrggbb again, so a tint can be tinted (an rgb() string here once came out
 * NaN when tinted again, which the canvas ignores, leaving the last colour: the black net over round three's heads).
 */
export function tint(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}

/** Light reaching each vertex (as its colour): `shade(y)` of its height in the part's frame, 1 where the sky reaches. */
export function shaded(geo: THREE.BufferGeometry, shade: (x: number, y: number, z: number) => number = () => 1): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const c: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const s = shade(pos.getX(i), pos.getY(i), pos.getZ(i));
    c.push(s, s - 0.03 * (1 - s), s - 0.1 * (1 - s)); // shade a little warm, so a white hen goes warm grey under her and not green-grey
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return geo;
}

/** Parts baked into one geometry: each made non-indexed with only position, normal, uv and colour, so any mix merges. */
export function bake(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const ready = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    g.clearGroups();
    return g;
  });
  const merged = mergeGeometries(ready);
  if (!merged) throw new Error('the animal\'s parts would not merge');
  return merged;
}

/** A sphere of radius 1 reshaped point by point by `shape` (given the unit sphere's point), its normals worked out again. */
export function shapedSphere(ws: number, hs: number, shape: (x: number, y: number, z: number) => [number, number, number], poles?: THREE.Vector3): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, ws, hs);
  // `poles` turns the sphere first so its poles (where its uvs pinch) point that way and its uvs' rows run round that axis: the body's
  // poles go under her neck and under her tail, where they are hidden, and its feathers lie pointing back along her.
  if (poles) geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), poles.clone().normalize()));
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = shape(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * A tapered tube from `a` to `b` (each [x, y, z]), `ra` and `rb` its radii at each end, `sides` round and `rings` along, open at both ends:
 * the neck, a shank, a toe. Its uvs run round it (u) and from `a` to `b` (v).
 */
export function tube(a: readonly number[], b: readonly number[], ra: number, rb: number, sides: number, rings = 1): THREE.BufferGeometry {
  const [ax = 0, ay = 0, az = 0] = a;
  const [bx = 0, by = 0, bz = 0] = b;
  const len = Math.hypot(bx - ax, by - ay, bz - az);
  const geo = new THREE.CylinderGeometry(rb, ra, len, sides, rings, true);
  geo.translate(0, len / 2, 0);
  const dir = new THREE.Vector3(bx - ax, by - ay, bz - az).normalize();
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  geo.translate(ax, ay, az);
  return geo;
}

/** One ring of a lathe: its middle (`y`, `z`), half its width, its height above and below the middle, how square it is (`n`, 2 round; `nd` below the middle if not the same), and `slant` m of z per m up. */
export interface Ring { z: number; y: number; w: number; up: number; down: number; n: number; nd?: number; slant?: number }

/** A signed power, for a superellipse's point: the sign of `v` kept. */
const spow = (v: number, p: number): number => Math.sign(v) * Math.abs(v) ** p;

/**
 * A body turned along z through `rings` (front first), `sides` round each: a superellipse of each ring's width and heights, its seam along the
 * bottom (under a belly, where it is hidden) and its normals there made one. Its uvs run round it from the bottom (u) and along it (v 0 at the
 * first ring). The pig's body and head (#1398).
 */
export function lathe(rings: readonly Ring[], sides: number): THREE.BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  rings.forEach((r, i) => {
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const sx = Math.sin(a);
      const sy = -Math.cos(a);
      const p = 2 / (sy < 0 ? r.nd ?? r.n : r.n);
      const y = r.y + (sy > 0 ? r.up : r.down) * spow(sy, p);
      position.push(r.w * spow(sx, p), y, r.z + (r.slant ?? 0) * (y - r.y));
      uv.push(j / sides, i / (rings.length - 1));
    }
  });
  const index: number[] = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j;
      const b = a + sides + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1); // wound so its faces look out (wound the other way, the near side was culled and the far side's inside drawn)
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const normal = geo.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let i = 0; i < rings.length; i++) { // the seam's two columns share one normal, so no crease shows along it
    const a = i * (sides + 1);
    const b = a + sides;
    v.set(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
    normal.setXYZ(a, v.x, v.y, v.z);
    normal.setXYZ(b, v.x, v.y, v.z);
  }
  return geo;
}

/**
 * A tapering limb along `path` (each [x, y, z, radius], from its top), `sides` round, each ring square to the path, open at both ends: a
 * leg, a tail. Its uvs run round it (u) and along it by length (v 0 at the top).
 */
export function limb(path: ReadonlyArray<readonly [number, number, number, number]>, sides: number): THREE.BufferGeometry {
  const pts = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const along: number[] = [0];
  for (let i = 1; i < pts.length; i++) along.push((along[i - 1] ?? 0) + (pts[i]?.distanceTo(pts[i - 1] ?? new THREE.Vector3()) ?? 0));
  const total = along[along.length - 1] ?? 1;
  const position: number[] = [];
  const uv: number[] = [];
  const side = new THREE.Vector3(1, 0, 0);
  path.forEach(([, , , radius], i) => {
    const here = pts[i] ?? new THREE.Vector3();
    const dir = (pts[Math.min(pts.length - 1, i + 1)] ?? here).clone().sub(pts[Math.max(0, i - 1)] ?? here).normalize();
    const n = side.clone().sub(dir.clone().multiplyScalar(side.dot(dir))).normalize(); // across, square to the path
    const b = dir.clone().cross(n);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const p = here.clone().addScaledVector(n, Math.cos(a) * radius).addScaledVector(b, Math.sin(a) * radius);
      position.push(p.x, p.y, p.z);
      uv.push(j / sides, (along[i] ?? 0) / total);
    }
  });
  const index: number[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j;
      const c = a + sides + 1;
      index.push(a, a + 1, c, a + 1, c + 1, c); // wound so its faces look out
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** A value along a curve through `points` ([at, value], `at` rising), eased between each pair so the curve has no corners. */
export function curve(points: ReadonlyArray<readonly [number, number]>, at: number): number {
  const first = points[0];
  if (!first) return 0;
  if (at <= first[0]) return first[1];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) break;
    if (at <= b[0]) {
      const f = (at - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * f * f * (3 - 2 * f);
    }
  }
  return points[points.length - 1]?.[1] ?? 0;
}

/** What the farm animals' parts are (#1895, world/kits/catalogue.ts): shapes, not pieces of their own. */
export const KIT: Kit = {
  name: 'Animal parts',
  about: 'The shapes the farm animals are built from, shared by the hens (farmAnimals.ts) and the pig (pig.ts)',
  pieces: [],
  noPieces: 'only shapes: each animal is a piece of its own kit',
  helpers: {
    tint: 'returns a colour: an #rrggbb lightened or darkened',
    shaded: 'sets a part\'s vertex colours to the light reaching it',
    bake: 'merges parts into one geometry',
    shapedSphere: 'a sphere reshaped point by point, the base of most parts',
    tube: 'a tapered open tube between two points',
    lathe: 'a body turned through superellipse rings, the pig\'s body and head',
    limb: 'a tapering limb along a path, a leg or a tail',
    curve: 'returns a number: a value eased along a curve through points',
  },
};
