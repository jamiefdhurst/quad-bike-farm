import * as THREE from 'three';
import { sampleMesh, type Kit } from '../../world/kits/catalogue.ts';

// A chain of oval steel links laid along a path, each turned a quarter from the one before as a real chain hangs (#142's snow chains first;
// a tow chain or a gate chain can take it too). One geometry for the lot, so a chain costs one mesh. Each link is a low ring (4 by 3
// segments, 24 triangles): at the sizes chains come in, more is only seen in a close-up nobody takes.

const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);

/** Points every `pitch` metres along a polyline (`points`, Vector3s), with the way it runs at each. */
export function alongPath(points: THREE.Vector3[], pitch: number): { at: THREE.Vector3; dir: THREE.Vector3 }[] {
  const out: { at: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  let carry = pitch / 2; // the first link's middle is half a link in
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = a.distanceTo(b);
    if (len < 1e-6) continue;
    const dir = b.clone().sub(a).divideScalar(len);
    let d = carry;
    for (; d <= len; d += pitch) out.push({ at: a.clone().addScaledVector(dir, d), dir });
    carry = d - len;
  }
  return out;
}

/**
 * The links along `points` as one geometry. `normal(at)` gives the way a link's flat faces for the first of each pair (the next is turned
 * a quarter about the chain); `link` is the inside length of a link, `wire` the thickness of its steel.
 */
export function linkChainGeometry(points: THREE.Vector3[], { link = 0.026, wire = 0.0045, normal = () => UP }: { link?: number; wire?: number; normal?: (at: THREE.Vector3) => THREE.Vector3 } = {}): THREE.BufferGeometry {
  const pitch = link * 0.82; // links overlap where they hook through each other
  const ring = new THREE.TorusGeometry(link * 0.32, wire / 2, 3, 4).rotateZ(Math.PI / 4).scale(1.65, 1, 1);
  const pos = ring.attributes.position;
  const nor = ring.attributes.normal;
  if (!ring.index) throw new TypeError('linkChainGeometry: the ring has no index'); // a torus always has one
  const idx = ring.index.array;
  const spots = alongPath(points, pitch);
  const positions = new Float32Array(spots.length * idx.length * 3);
  const normals = new Float32Array(spots.length * idx.length * 3);
  const m = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  let k = 0;
  spots.forEach((s, j) => {
    n.copy(normal(s.at));
    n.addScaledVector(s.dir, -n.dot(s.dir));
    if (n.lengthSq() < 1e-8) n.copy(Math.abs(s.dir.y) < 0.9 ? UP : ACROSS).addScaledVector(s.dir, -n.dot(s.dir)); // along the normal: any square way
    n.normalize();
    b.crossVectors(s.dir, n);
    // The ring lies in its local x-y plane: x along the chain, y across it. Every other link stands on edge.
    if (j % 2) m.makeBasis(s.dir, b, n.clone().negate());
    else m.makeBasis(s.dir, n, b);
    m.setPosition(s.at);
    nm.getNormalMatrix(m);
    for (const i of idx) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      positions.set([v.x, v.y, v.z], k * 3);
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      normals.set([v.x, v.y, v.z], k * 3);
      k++;
    }
  });
  ring.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/** What the link chain kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Link chain',
  about: 'A chain of oval steel links laid along a path as one geometry: snow chains, a tow chain, a gate chain',
  helpers: {
    alongPath: 'a point along a path',
  },
  pieces: [
    {
      name: 'linkChainGeometry', about: 'The links along a polyline as one geometry, each turned a quarter from the one before',
      takes: 'points, { link, wire, normal }', sample: () => sampleMesh(linkChainGeometry([new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.5, 0.2, 0)])),
    },
  ],
};
