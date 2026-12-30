import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, lathe, rod, roundPath, sweepGeometry } from './quadGeometry.ts';
import { bevelBox, type Vec3 } from './detail/moulded.ts';

// What the quads built again from photos (#2331, #2332) are put together with: geometry stripped to merge into one mesh a material, the same piece
// on both sides, a rack's bars with the barn find's rusted away, an inner wall and a decal laid onto a moulded surface. Which quad it is for is
// never known here.

export const strip = <G extends THREE.BufferGeometry>(g: G): THREE.BufferGeometry => {
  const o = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k);
  return o;
};
export const merged = (geos: readonly THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(geos.map(strip));

export function put(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name?: string): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/** The same corners on the quad's other side. */
export const flipX = (pts: readonly Vec3[]): Vec3[] => pts.map(([x, y, z]): Vec3 => [-x, y, z]);
/** Both sides' tubes through `pts`, which are the left's. */
export const pair = (pts: readonly Vec3[], r: number, opts?: Parameters<typeof bentTube>[2]): THREE.BufferGeometry[] => [bentTube(pts, r, opts), bentTube(flipX(pts), r, opts)];
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, c = 0.003): THREE.BufferGeometry => bevelBox(w, h, d, c).translate(x, y, z);

/**
 * A tube welded at both ends to rails: `corners` run from the middle of one rail to the middle of the other, `into` is how far along the tube
 * each rail's skin is from there (its radius, or more where the tube meets it at a slant). From the skin in it narrows, so no cut end can
 * show, however near the rail's own thickness the tube is (#2333).
 */
export function weldedTube(corners: readonly Vec3[], r: number, into: number | readonly [number, number], { bend = 0.05, steps = 3, radial = 7 }: { bend?: number; steps?: number; radial?: number } = {}): THREE.BufferGeometry {
  const path = roundPath(corners, bend, steps);
  const [first, last] = typeof into === 'number' ? [into, into] : into;
  const end = (a: THREE.Vector3, b: THREE.Vector3, d: number): [THREE.Vector3, number][] => {
    const along = b.clone().sub(a);
    const long = along.length();
    along.normalize();
    return [[a, r * 0.45], [a.clone().addScaledVector(along, Math.min(d - 0.0005, long * 0.45)), r]];
  };
  const rings: [THREE.Vector3, number][] = [
    ...end(path[0], path[1], first),
    ...path.slice(1, -1).map((p): [THREE.Vector3, number] => [p, r]),
    ...end(path[path.length - 1], path[path.length - 2], last).reverse(),
  ];
  return sweepGeometry(rings.map(([p]) => p), (_t, i) => rings[i][1], { radial });
}

/** A rack's bars lost to rust (`skip`) and the one left hanging (`hang`), by number: the barn find's (rustyDamage.ts planDamage). */
export interface BarDecay { skip?: readonly number[]; hang?: number | null }

/** One bar of a rack from `a` to `b`, unless it has rusted away; the one left hanging has broken at its middle and drops. */
export function bar(i: number, a: Vec3, b: Vec3, r: number, decay: BarDecay | null | undefined): THREE.BufferGeometry[] {
  if (decay?.skip?.includes(i)) return [];
  if (decay?.hang !== i) return [rod(a, b, r, 7)];
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const past: Vec3 = [a[0] + (b[0] - a[0]) * 0.62, mid[1] - 0.09, a[2] + (b[2] - a[2]) * 0.62];
  return [rod(a, mid, r, 7), rod(mid, past, r, 7)];
}

/** A flat wall standing fore and aft at `x`, its outline in [z, y], 3 mm thick. */
export function archSide(outline: readonly (readonly [number, number])[], x: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.003, bevelEnabled: false });
  return g.rotateY(-Math.PI / 2).translate(x, 0, 0);
}

/** A round cover turned from `points` ([radius, out]) on the engine's side `s`, its middle at (x, y, z). */
export const disc = (points: readonly (readonly number[])[], s: number, x: number, y: number, z: number, n = 22): THREE.BufferGeometry =>
  strip(toCreasedNormals(lathe(points, n), 0.7).rotateZ(-s * (Math.PI / 2)).translate(x, y, z));

/** A cast case standing out from the engine's side at `x`, its outline in [z, y] off the photo, its edge bevelled. */
export function cast(outline: readonly (readonly [number, number])[], s: number, x: number, deep: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(-s * z, y))), { depth: deep, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelOffset: -0.007, bevelSegments: 1 });
  return strip(g.rotateY(s * (Math.PI / 2)).translate(s * x, 0, 0));
}

/** A skid plate: a sheet through `curl` ([y, z], from its top round under the frame), `half` its half-width at each, with a flange down each side. */
export function curledSheet(curl: readonly (readonly [number, number])[], half: (i: number) => number): THREE.BufferGeometry {
  const sheet = new THREE.BufferGeometry();
  const pos: number[] = [];
  const idx: number[] = [];
  curl.forEach(([y, z], i) => {
    const w = half(i);
    for (const [x, back] of [[-w, 0.02], [-w + 0.006, 0], [w - 0.006, 0], [w, 0.02]]) pos.push(x, y + (i > 3 ? back : back * 0.3), z - (i > 3 ? 0 : back));
    if (i) for (let k = 0; k < 3; k++) { const a = (i - 1) * 4 + k; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
  });
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sheet.setIndex(idx);
  const plate = sheet.toNonIndexed();
  plate.computeVertexNormals();
  return plate;
}

/** How a patch shows its decal: the part of the picture's height it takes, from the bottom up, and of its width, and how far it leans forwards for its height. */
export interface Cut { crop?: readonly [number, number]; across?: readonly [number, number]; slant?: number }

/** A patch `size` metres laid onto a surface, 2 mm off it: `from` a point ahead of its middle, looking `way`, `across` the direction its words run. Null where it would hang over an edge. */
export function laid(size: readonly [number, number], onto: THREE.Object3D, from: Vec3, way: Vec3, across: Vec3, steps: readonly [number, number], { crop: [v0, v1] = [0, 1], across: [u0, u1] = [0, 1], slant = 0 }: Cut = {}): THREE.BufferGeometry | null {
  const dir = new THREE.Vector3(...way).normalize();
  const u = new THREE.Vector3(...across).normalize();
  const v = new THREE.Vector3().crossVectors(u, dir).normalize();
  const ray = new THREE.Raycaster();
  const g = new THREE.PlaneGeometry(...size, ...steps);
  const { position: pos, uv } = g.attributes;
  for (let i = 0; i < pos.count; i++) {
    const at = new THREE.Vector3(...from).addScaledVector(u, pos.getX(i) + slant * pos.getY(i)).addScaledVector(v, pos.getY(i));
    ray.set(at, dir);
    const hit = ray.intersectObject(onto, false)[0];
    if (!hit) return null;
    pos.setXYZ(i, hit.point.x - dir.x * 0.002, hit.point.y - dir.y * 0.002, hit.point.z - dir.z * 0.002);
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  g.computeVertexNormals();
  return g;
}

/** How big a decal is, from the mesh the kit made. */
export function sizeOf(decal: THREE.Mesh): [number, number] {
  decal.geometry.computeBoundingBox();
  const size = decal.geometry.boundingBox?.getSize(new THREE.Vector3());
  if (!size) throw new TypeError('quadPieces: a decal with no size');
  return [size.x, size.y];
}

/** How far round the foot on the end of a kickstart turns to stand on, in radians. */
const FOLD_OUT = -1.25;

/** The hinged foot on the end of a kickstart, a group that turns out from the quad to stand on (`fold`, which quad.ts reads): made lying ahead along the engine. */
export function kickFoot(kick: THREE.Object3D, at: Vec3): THREE.Group {
  const foot = new THREE.Group();
  foot.name = 'kickFoot';
  foot.userData.keep = true;
  foot.userData.fold = FOLD_OUT;
  foot.position.set(...at);
  kick.add(foot);
  return foot;
}
